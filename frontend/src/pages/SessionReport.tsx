import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api';
import {
  COMPETENCY_LABELS,
  READINESS_LABELS,
  type AnswerScore,
  type InterviewSession,
  type Job,
  type Question,
  type SessionReport as Report,
} from '@interviewflow/shared';

const readinessColor: Record<Report['readiness'], string> = {
  strong_hire: 'text-emerald-400',
  hire: 'text-green-400',
  borderline: 'text-amber-400',
  no_hire: 'text-red-400',
};

export default function SessionReport() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [session, setSession] = useState<(InterviewSession & { job: Job }) | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [scores, setScores] = useState<AnswerScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .getSession(id)
      .then((r) => {
        if (r.session.status !== 'completed') {
          navigate(`/sessions/${id}`, { replace: true });
          return;
        }
        setSession(r.session);
        setQuestions(r.questions);
        setScores(r.scores);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  if (loading) return <p className="text-slate-400">Loading report…</p>;
  if (error) return <p className="text-red-400">{error}</p>;
  if (!session?.report) return <p className="text-slate-400">No report available.</p>;

  const report = session.report;
  const scoreByQuestion = new Map(scores.map((s) => [s.question_id, s]));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/dashboard" className="text-sm text-slate-400 hover:text-white">← Dashboard</Link>

      <div className="card text-center">
        <p className="text-sm text-slate-400">{session.job?.title}</p>
        <div className="my-2 text-5xl font-extrabold">{report.overall}<span className="text-2xl text-slate-500">/100</span></div>
        <p className={`text-lg font-semibold ${readinessColor[report.readiness]}`}>
          {READINESS_LABELS[report.readiness]}
        </p>
        <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300">{report.summary}</p>
      </div>

      <div className="card">
        <h2 className="mb-3 text-lg font-semibold">Competency breakdown</h2>
        <div className="space-y-3">
          {report.breakdown.map((b) => (
            <div key={b.competency}>
              <div className="mb-1 flex justify-between text-sm">
                <span>{COMPETENCY_LABELS[b.competency]}</span>
                <span className="text-slate-400">{b.score}/10</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-brand-600" style={{ width: `${b.score * 10}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card">
          <h3 className="mb-2 font-semibold text-emerald-400">Strengths</h3>
          <ul className="list-inside list-disc space-y-1 text-sm text-slate-300">
            {report.strengths.length ? report.strengths.map((s, i) => <li key={i}>{s}</li>) : <li>—</li>}
          </ul>
        </div>
        <div className="card">
          <h3 className="mb-2 font-semibold text-amber-400">Areas to improve</h3>
          <ul className="list-inside list-disc space-y-1 text-sm text-slate-300">
            {report.weaknesses.length ? report.weaknesses.map((s, i) => <li key={i}>{s}</li>) : <li>—</li>}
          </ul>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Question-by-question</h2>
        {questions.map((q, i) => {
          const s = scoreByQuestion.get(q.id);
          const avg = s
            ? Math.round(
                ((s.technical_relevance + s.communication_clarity + s.problem_solving_depth + s.role_fit) / 4) * 10,
              ) / 10
            : 0;
          return (
            <details key={q.id} className="card">
              <summary className="cursor-pointer list-none">
                <span className="font-medium">Q{i + 1}. {q.text}</span>
                <span className="float-right text-slate-400">{avg}/10</span>
              </summary>
              {s && (
                <div className="mt-3 space-y-2 text-sm">
                  <p className="text-slate-400">Your answer:</p>
                  <p className="rounded-lg bg-slate-950 p-3 text-slate-300">{s.answer_text || '(no answer)'}</p>
                  <p className="text-slate-300"><span className="text-slate-500">Feedback: </span>{s.feedback}</p>
                </div>
              )}
            </details>
          );
        })}
      </div>
    </div>
  );
}
