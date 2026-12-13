import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { COMPETENCY_LABELS, COMPETENCIES } from '@interviewflow/shared';

export default function Home() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-3xl text-center">
      <p className="mb-3 inline-block rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-brand-100">
        AI Interview Simulator
      </p>
      <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">
        Practise real interviews,<br className="hidden sm:block" /> scored like a hiring panel.
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-slate-400">
        Paste a job description. InterviewFlow generates job-specific questions, listens to your
        answers on camera, and scores each one against a structured hiring rubric — then gives you a
        hire-readiness report.
      </p>

      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link to={user ? '/dashboard' : '/signup'} className="btn-primary w-full sm:w-auto">
          {user ? 'Go to dashboard' : 'Start practising free'}
        </Link>
        <Link to={user ? '/dashboard' : '/login'} className="btn-ghost w-full sm:w-auto">
          {user ? 'View your sessions' : 'Log in'}
        </Link>
      </div>

      <div className="mt-10 grid gap-3 text-left sm:grid-cols-2">
        {COMPETENCIES.map((c) => (
          <div key={c} className="card">
            <h3 className="font-semibold">{COMPETENCY_LABELS[c]}</h3>
            <p className="mt-1 text-sm text-slate-400">
              Every answer is scored 0–10 on {COMPETENCY_LABELS[c].toLowerCase()}.
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
