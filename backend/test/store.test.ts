import { beforeEach, describe, expect, it } from 'vitest';
import { admin, _resetForTests } from '../src/lib/supabase.js';

beforeEach(() => _resetForTests());

describe('local data layer (Supabase emulator)', () => {
  it('inserts and selects rows', async () => {
    const ins = await admin
      .from('jobs')
      .insert({ title: 'Engineer', description: 'd', user_id: 'u1' })
      .select('*')
      .single();
    expect(ins.error).toBeNull();
    expect(ins.data.id).toBeDefined();

    const got = await admin.from('jobs').select('*').eq('user_id', 'u1');
    expect(got.data).toHaveLength(1);
    expect(got.data[0].title).toBe('Engineer');
  });

  it('applies table defaults on insert', async () => {
    const r = await admin.from('sessions').insert({ job_id: 'j', user_id: 'u' }).select('*').single();
    expect(r.data.status).toBe('in_progress');
    expect(r.data.report).toBeNull();
    expect(r.data.completed_at).toBeNull();
    expect(r.data.created_at).toBeTruthy();
  });

  it('filters with eq and gte', async () => {
    await admin.from('scores').insert([{ v: 1 }, { v: 5 }, { v: 9 }]);
    const r = await admin.from('scores').select('*').gte('v', 5);
    expect(r.data.map((x: any) => x.v).sort((a: number, b: number) => a - b)).toEqual([5, 9]);
  });

  it('orders ascending and descending', async () => {
    await admin.from('jobs').insert([
      { title: 'a', created_at: '2020' },
      { title: 'b', created_at: '2022' },
      { title: 'c', created_at: '2021' },
    ]);
    const desc = await admin.from('jobs').select('*').order('created_at', { ascending: false });
    expect(desc.data.map((x: any) => x.title)).toEqual(['b', 'c', 'a']);
  });

  it('maybeSingle returns null when absent; single errors when not exactly one', async () => {
    const m = await admin.from('jobs').select('*').eq('id', 'nope').maybeSingle();
    expect(m.data).toBeNull();
    expect(m.error).toBeNull();

    const s = await admin.from('jobs').select('*').eq('id', 'nope').single();
    expect(s.error).not.toBeNull();
  });

  it('counts matching rows with head', async () => {
    await admin.from('sessions').insert([{ user_id: 'u' }, { user_id: 'u' }, { user_id: 'v' }]);
    const r = await admin
      .from('sessions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', 'u');
    expect(r.count).toBe(2);
    expect(r.data).toBeNull();
  });

  it('resolves to-one embeds via <alias>_id', async () => {
    const job = await admin
      .from('jobs')
      .insert({ title: 'Platform Engineer', description: 'd' })
      .select('*')
      .single();
    await admin.from('sessions').insert({ user_id: 'u', job_id: job.data.id });

    const r = await admin.from('sessions').select('id, job:jobs(title)').eq('user_id', 'u').single();
    expect(r.data.job.title).toBe('Platform Engineer');
  });

  it('updates matching rows', async () => {
    const j = await admin.from('jobs').insert({ title: 'x' }).select('*').single();
    await admin.from('jobs').update({ title: 'y' }).eq('id', j.data.id);
    const r = await admin.from('jobs').select('title').eq('id', j.data.id).single();
    expect(r.data.title).toBe('y');
  });

  it('deletes matching rows', async () => {
    await admin.from('jobs').insert([
      { title: 'keep', user_id: 'u' },
      { title: 'drop', user_id: 'v' },
    ]);
    await admin.from('jobs').delete().eq('user_id', 'v');
    const r = await admin.from('jobs').select('*');
    expect(r.data).toHaveLength(1);
    expect(r.data[0].title).toBe('keep');
  });

  it('upsert inserts, then updates on the conflict key', async () => {
    await admin.from('profiles').upsert({ id: 'p1', plan: 'free' }, { onConflict: 'id' });
    await admin.from('profiles').upsert({ id: 'p1', plan: 'pro' }, { onConflict: 'id' });
    const r = await admin.from('profiles').select('*').eq('id', 'p1');
    expect(r.data).toHaveLength(1);
    expect(r.data[0].plan).toBe('pro');
  });
});
