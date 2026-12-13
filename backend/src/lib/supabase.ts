// ----------------------------------------------------------------------------
// LOCAL-MODE backend data layer.
//
// This file replaces the original Supabase service-role client so the app can
// run fully on one machine with no external services. It keeps the SAME surface
// the routes already use — `admin.from('table')...` query chains and
// `getUserFromToken()` — so none of the route/middleware code had to change.
//
// Data is persisted to a JSON file next to the backend so it survives restarts.
// The original Supabase version is preserved in /_local-mode-backup.
// ----------------------------------------------------------------------------
import { randomUUID, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Row = Record<string, any>;

interface DB {
  users: Array<{ id: string; email: string; passwordHash: string; created_at: string }>;
  tokens: Record<string, string>; // access token -> user id
  profiles: Row[];
  jobs: Row[];
  sessions: Row[];
  questions: Row[];
  scores: Row[];
}

// LOCALDB_PATH overrides where the store is persisted (used by tests). The
// special value ':memory:' keeps everything in RAM and never touches disk —
// this is what the test suite uses so it can't clobber the real local database.
const DB_PATH =
  process.env.LOCALDB_PATH || resolve(dirname(fileURLToPath(import.meta.url)), '../../.localdb.json');
const IN_MEMORY = DB_PATH === ':memory:';

const EMPTY: DB = { users: [], tokens: {}, profiles: [], jobs: [], sessions: [], questions: [], scores: [] };

function loadDB(): DB {
  if (IN_MEMORY || !existsSync(DB_PATH)) return { ...EMPTY };
  try {
    const parsed = JSON.parse(readFileSync(DB_PATH, 'utf8')) as Partial<DB>;
    return { ...EMPTY, ...parsed };
  } catch {
    return { ...EMPTY };
  }
}

const db: DB = loadDB();

function save(): void {
  if (IN_MEMORY) return;
  writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

/**
 * Test-only: wipe the store back to empty. Combined with LOCALDB_PATH=':memory:'
 * this gives each test a clean, isolated database with no disk side effects.
 */
export function _resetForTests(): void {
  db.users = [];
  db.tokens = {};
  db.profiles = [];
  db.jobs = [];
  db.sessions = [];
  db.questions = [];
  db.scores = [];
}

const now = () => new Date().toISOString();

// ---- defaults applied on insert, per table (mirrors the SQL schema) ---------
function withDefaults(table: keyof DB, row: Row): Row {
  const base: Row = { ...row };
  if (base.id === undefined) base.id = randomUUID();
  if (base.created_at === undefined) base.created_at = now();
  if (table === 'profiles' && base.plan === undefined) base.plan = 'free';
  if (table === 'sessions') {
    if (base.status === undefined) base.status = 'in_progress';
    if (base.report === undefined) base.report = null;
    if (base.completed_at === undefined) base.completed_at = null;
  }
  if (table === 'jobs' && base.company === undefined) base.company = null;
  return base;
}

// ---- select-string parsing (columns + to-one embeds like job:jobs(...)) -----
interface Embed {
  alias: string;
  table: keyof DB;
  cols: string[] | '*';
}
interface ParsedSelect {
  columns: string[] | '*';
  embeds: Embed[];
}

/** Split on top-level commas only (ignore commas inside parentheses). */
function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseSelect(sel: string): ParsedSelect {
  const columns: string[] = [];
  const embeds: Embed[] = [];
  let star = false;
  for (const part of splitTopLevel(sel)) {
    const m = part.match(/^(\w+)\s*:\s*(\w+)\s*\((.*)\)$/s);
    if (m) {
      const inner = m[3].trim();
      embeds.push({
        alias: m[1],
        table: m[2] as keyof DB,
        cols: inner === '*' ? '*' : splitTopLevel(inner),
      });
    } else if (part === '*') {
      star = true;
    } else {
      columns.push(part);
    }
  }
  return { columns: star ? '*' : columns, embeds };
}

function project(row: Row, cols: string[] | '*'): Row {
  if (cols === '*') return { ...row };
  const out: Row = {};
  for (const c of cols) out[c] = row[c];
  return out;
}

function shape(row: Row, parsed: ParsedSelect): Row {
  const out = project(row, parsed.columns);
  for (const e of parsed.embeds) {
    // To-one embed: the foreign key on this row is `${alias}_id`.
    const fk = `${e.alias}_id`;
    const target = (db[e.table] as Row[]).find((r) => r.id === row[fk]);
    out[e.alias] = target ? project(target, e.cols) : null;
  }
  return out;
}

// ---- the minimal query builder the routes rely on ---------------------------
type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete';
interface Filter {
  op: 'eq' | 'gte';
  col: string;
  val: any;
}
interface Result {
  data: any;
  error: { message: string } | null;
  count?: number | null;
}

class Query implements PromiseLike<Result> {
  private table: keyof DB;
  private op: Op = 'select';
  private filters: Filter[] = [];
  private payload: Row | Row[] | null = null;
  private onConflict: string | null = null;
  private selectStr: string | null = null;
  private orderCol: string | null = null;
  private orderAsc = true;
  private countMode = false;
  private headMode = false;
  private cardinality: 'many' | 'maybe' | 'one' = 'many';

  constructor(table: keyof DB) {
    this.table = table;
  }

  select(str: string, opts?: { count?: string; head?: boolean }): this {
    this.selectStr = str;
    if (opts?.count) this.countMode = true;
    if (opts?.head) this.headMode = true;
    return this;
  }
  insert(payload: Row | Row[]): this {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }
  update(payload: Row): this {
    this.op = 'update';
    this.payload = payload;
    return this;
  }
  upsert(payload: Row | Row[], opts?: { onConflict?: string }): this {
    this.op = 'upsert';
    this.payload = payload;
    this.onConflict = opts?.onConflict ?? null;
    return this;
  }
  delete(): this {
    this.op = 'delete';
    return this;
  }
  eq(col: string, val: any): this {
    this.filters.push({ op: 'eq', col, val });
    return this;
  }
  gte(col: string, val: any): this {
    this.filters.push({ op: 'gte', col, val });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }): this {
    this.orderCol = col;
    this.orderAsc = opts?.ascending !== false;
    return this;
  }
  maybeSingle(): this {
    this.cardinality = 'maybe';
    return this;
  }
  single(): this {
    this.cardinality = 'one';
    return this;
  }

  private rows(): Row[] {
    return db[this.table] as Row[];
  }

  private matches(row: Row): boolean {
    return this.filters.every((f) =>
      f.op === 'eq' ? row[f.col] === f.val : row[f.col] >= f.val,
    );
  }

  private finalize(list: Row[]): Result {
    const parsed = this.selectStr ? parseSelect(this.selectStr) : { columns: '*' as const, embeds: [] };
    let shaped = list.map((r) => shape(r, parsed));
    if (this.orderCol) {
      const col = this.orderCol;
      shaped = shaped.sort((a, b) => {
        if (a[col] === b[col]) return 0;
        return (a[col] < b[col] ? -1 : 1) * (this.orderAsc ? 1 : -1);
      });
    }
    if (this.cardinality === 'maybe') return { data: shaped[0] ?? null, error: null };
    if (this.cardinality === 'one') {
      if (shaped.length !== 1) return { data: shaped[0] ?? null, error: { message: 'Expected exactly one row' } };
      return { data: shaped[0], error: null };
    }
    return { data: shaped, error: null };
  }

  private run(): Result {
    const list = this.rows();

    if (this.op === 'select') {
      const filtered = list.filter((r) => this.matches(r));
      if (this.headMode || this.countMode) {
        return { data: null, error: null, count: filtered.length };
      }
      return this.finalize(filtered);
    }

    if (this.op === 'insert') {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const created = incoming.map((r) => withDefaults(this.table, r));
      list.push(...created);
      save();
      if (this.selectStr) return this.finalize(created);
      return { data: null, error: null };
    }

    if (this.op === 'upsert') {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const affected: Row[] = [];
      for (const r of incoming) {
        const key = this.onConflict;
        const existing = key ? list.find((x) => x[key] === r[key]) : undefined;
        if (existing) {
          Object.assign(existing, r);
          affected.push(existing);
        } else {
          const created = withDefaults(this.table, r);
          list.push(created);
          affected.push(created);
        }
      }
      save();
      if (this.selectStr) return this.finalize(affected);
      return { data: null, error: null };
    }

    if (this.op === 'update') {
      const targets = list.filter((r) => this.matches(r));
      for (const r of targets) Object.assign(r, this.payload);
      save();
      if (this.selectStr) return this.finalize(targets);
      return { data: null, error: null };
    }

    // delete
    const keep = list.filter((r) => !this.matches(r));
    (db as unknown as Record<string, Row[]>)[this.table] = keep;
    save();
    return { data: null, error: null };
  }

  then<TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onfulfilled as any, onrejected as any);
  }
}

export const admin = {
  from(table: keyof DB) {
    return new Query(table);
  },
};

// ---- auth -------------------------------------------------------------------
class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const computed = scryptSync(pw, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(computed, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Create a user + their profile row. Throws AuthError(409) if the email exists. */
export function createUser(email: string, password: string): { id: string; email: string } {
  const normalized = email.trim().toLowerCase();
  if (db.users.some((u) => u.email === normalized)) {
    throw new AuthError('An account with this email already exists.', 409);
  }
  const id = randomUUID();
  db.users.push({ id, email: normalized, passwordHash: hashPassword(password), created_at: now() });
  db.profiles.push({ id, email: normalized, plan: 'free', created_at: now() });
  save();
  return { id, email: normalized };
}

/** Verify credentials and mint an access token. Throws AuthError(401) on failure. */
export function authenticate(email: string, password: string): {
  access_token: string;
  user: { id: string; email: string };
} {
  const normalized = email.trim().toLowerCase();
  const user = db.users.find((u) => u.email === normalized);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new AuthError('Invalid email or password.', 401);
  }
  const token = randomUUID() + randomUUID();
  db.tokens[token] = user.id;
  save();
  return { access_token: token, user: { id: user.id, email: user.email } };
}

/** Resolve the user for a bearer token (used by requireAuth middleware). */
export async function getUserFromToken(token: string) {
  const userId = db.tokens[token];
  if (!userId) return null;
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  return { id: user.id, email: user.email };
}

export { AuthError };
