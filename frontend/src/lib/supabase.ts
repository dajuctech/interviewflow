// ----------------------------------------------------------------------------
// LOCAL-MODE auth client.
//
// Stands in for the Supabase browser client so the app runs with no external
// service. It exposes the same `supabase.auth.*` surface the app already uses
// (getSession / onAuthStateChange / signUp / signInWithPassword / signOut),
// backed by the backend's local /api/auth endpoints and persisted in
// localStorage. The original Supabase version is preserved in /_local-mode-backup.
// ----------------------------------------------------------------------------
const BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const STORAGE_KEY = 'if_local_session';

interface LocalUser {
  id: string;
  email: string;
}
type LocalSession = { access_token: string; user: LocalUser } | null;

// Session typed loosely so it satisfies the app's imported Supabase `Session` type.
type Listener = (event: string, session: any) => void;
const listeners = new Set<Listener>();

function load(): LocalSession {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalSession) : null;
  } catch {
    return null;
  }
}

let current: LocalSession = load();

function persist(session: LocalSession): void {
  current = session;
  if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((cb) => cb(session ? 'SIGNED_IN' : 'SIGNED_OUT', session));
}

async function post(path: string, body: unknown): Promise<any> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const supabase = {
  auth: {
    async getSession() {
      return { data: { session: current as any }, error: null };
    },
    onAuthStateChange(cb: Listener) {
      listeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(cb);
            },
          },
        },
      };
    },
    async signUp({ email, password }: { email: string; password: string }) {
      try {
        await post('/auth/signup', { email, password });
        return { data: { user: null, session: null }, error: null };
      } catch (error) {
        return { data: { user: null, session: null }, error: error as Error };
      }
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      try {
        const data = await post('/auth/login', { email, password });
        const session: LocalSession = { access_token: data.access_token, user: data.user };
        persist(session);
        return { data: { session: session as any, user: data.user }, error: null };
      } catch (error) {
        return { data: { session: null, user: null }, error: error as Error };
      }
    },
    async signOut() {
      persist(null);
      return { error: null };
    },
  },
};
