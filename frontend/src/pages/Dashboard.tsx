import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type SessionListItem, type Usage } from '../services/api';
import { READINESS_LABELS, type Job } from '@interviewflow/shared';

export default function Dashboard() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // new job form
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [description, setDescription] = useState('');
  const [cv, setCv] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setError(null);
    try {
      const [j, s, u] = await Promise.all([api.listJobs(), api.listSessions(), api.usage()]);
      setJobs(j.jobs);
      setSessions(s.sessions);
      setUsage(u);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createJob(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createJob({ title, company: company || undefined, description, cv: cv || undefined });
      setTitle('');
      setCompany('');
      setDescription('');
      setCv('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-slate-400">Loading…</p>;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        {usage && (
          <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-300">
            {usage.plan === 'pro'
              ? 'Pro · unlimited'
              : `Free · ${usage.used}/${usage.limit} interviews this month`}
          </span>
        )}
      </div>

      {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 text-lg font-semibold">Add a job description</h2>
          <form onSubmit={createJob} className="space-y-3">
            <div>
              <label className="label">Job title</label>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)}
                placeholder="Senior Backend Engineer" required />
            </div>
            <div>
              <label className="label">Company (optional)</label>
              <input className="input" value={company} onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Inc." />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input min-h-[140px]" value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Paste the full job description here…" required />
            </div>
            <div>
              <label className="label">Your CV / résumé (optional)</label>
              <textarea className="input min-h-[120px]" value={cv}
                onChange={(e) => setCv(e.target.value)}
                placeholder="Paste your CV so the interviewer can ask about your actual experience…" />
              <p className="mt-1 text-xs text-slate-500">
                Add this and the interview will tailor questions to your background.
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Your CV is stored with your account and used only to generate your questions. If an
                AI model is configured, this text is sent to it to tailor the interview — avoid
                pasting sensitive personal details you don't want shared.
              </p>
            </div>
            <button className="btn-primary w-full" disabled={saving}>
              {saving ? 'Saving…' : 'Save job'}
            </button>
          </form>
        </div>

        <div className="space-y-4">
          <div>
            <h2 className="mb-3 text-lg font-semibold">Your jobs</h2>
            {jobs.length === 0 ? (
              <p className="text-sm text-slate-500">No jobs yet. Add one to start an interview.</p>
            ) : (
              <ul className="space-y-2">
                {jobs.map((job) => (
                  <li key={job.id}>
                    <Link to={`/jobs/${job.id}`}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 hover:border-brand-600">
                      <span>
                        <span className="font-medium">{job.title}</span>
                        {job.company && <span className="text-slate-500"> · {job.company}</span>}
                      </span>
                      <span className="text-brand-100">Start →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Recent interviews</h2>
        {sessions.length === 0 ? (
          <p className="text-sm text-slate-500">No interviews yet.</p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((s) => (
              <li key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <span>
                  <span className="font-medium">{s.job?.title ?? 'Interview'}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    {new Date(s.created_at).toLocaleDateString()}
                  </span>
                </span>
                {s.status === 'completed' && s.report ? (
                  <Link to={`/sessions/${s.id}/report`} className="text-sm text-brand-100">
                    {s.report.overall}/100 · {READINESS_LABELS[s.report.readiness]} →
                  </Link>
                ) : (
                  <Link to={`/sessions/${s.id}`} className="text-sm text-amber-300">
                    In progress →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
