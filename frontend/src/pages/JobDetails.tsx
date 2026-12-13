import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api';
import type { Job } from '@interviewflow/shared';

export default function JobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .getJob(id)
      .then((r) => setJob(r.job))
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [id]);

  async function start() {
    if (!id) return;
    setStarting(true);
    setError(null);
    try {
      const { session } = await api.startSession(id);
      navigate(`/sessions/${session.id}`);
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === 'UPGRADE_REQUIRED') {
        navigate('/upgrade');
        return;
      }
      setError(err.message);
      setStarting(false);
    }
  }

  async function remove() {
    if (!id || !confirm('Delete this job and its interviews?')) return;
    await api.deleteJob(id);
    navigate('/dashboard');
  }

  if (loading) return <p className="text-slate-400">Loading…</p>;
  if (!job) return <p className="text-red-400">{error ?? 'Job not found.'}</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link to="/dashboard" className="text-sm text-slate-400 hover:text-white">← Dashboard</Link>
      <div className="card">
        <h1 className="text-2xl font-bold">{job.title}</h1>
        {job.company && <p className="text-slate-400">{job.company}</p>}
        <pre className="mt-4 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-4 text-sm text-slate-300">
{job.description}
        </pre>
        {job.cv ? (
          <p className="mt-3 text-xs text-emerald-400">✓ CV attached — questions will be tailored to your experience.</p>
        ) : (
          <p className="mt-3 text-xs text-slate-500">No CV attached. Add one on the dashboard to get experience-specific questions.</p>
        )}
      </div>

      {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="btn-primary flex-1" onClick={() => void start()} disabled={starting}>
          {starting ? 'Generating questions…' : 'Start interview'}
        </button>
        <button className="btn-ghost" onClick={() => void remove()}>Delete</button>
      </div>
      <p className="text-center text-xs text-slate-500">
        A structured interview — intro, company & motivation, your experience, role deep-dive, then behavioural questions.
      </p>
    </div>
  );
}
