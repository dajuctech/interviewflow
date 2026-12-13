import { Router } from 'express';
import { admin } from '../lib/supabase.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { generateQuestions, scoreAnswer, generateReport } from '../services/openai.service.js';
import type { Competency, RubricScore } from '@interviewflow/shared';

const router = Router();
router.use(requireAuth);

const FREE_SESSION_LIMIT = Number(process.env.FREE_SESSION_LIMIT || 3);

function startOfMonthISO(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** List the user's sessions with their job title. */
router.get('/', async (req: AuthedRequest, res) => {
  const { data, error } = await admin
    .from('sessions')
    .select('id, status, created_at, completed_at, report, job:jobs(title, company)')
    .eq('user_id', req.userId!)
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json({ sessions: data });
});

/** Start a new interview session for a job: generates and stores the questions. */
router.post('/', async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const jobId = req.body?.job_id;
  if (typeof jobId !== 'string' || !jobId) {
    return res.status(400).json({ error: 'job_id is required' });
  }

  // Enforce free-plan monthly limit.
  const { data: profile } = await admin.from('profiles').select('plan').eq('id', userId).maybeSingle();
  if ((profile?.plan ?? 'free') === 'free') {
    const { count } = await admin
      .from('sessions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', startOfMonthISO());
    if ((count ?? 0) >= FREE_SESSION_LIMIT) {
      return res.status(402).json({
        error: `Free plan is limited to ${FREE_SESSION_LIMIT} interviews per month. Upgrade to continue.`,
        code: 'UPGRADE_REQUIRED',
      });
    }
  }

  const { data: job, error: jobErr } = await admin
    .from('jobs')
    .select('*')
    .eq('id', jobId)
    .eq('user_id', userId)
    .maybeSingle();
  if (jobErr) return res.status(500).json({ error: jobErr.message });
  if (!job) return res.status(404).json({ error: 'Job not found' });

  let generated;
  try {
    generated = await generateQuestions(job);
  } catch (e) {
    return res.status(502).json({ error: `Question generation failed: ${(e as Error).message}` });
  }

  const { data: session, error: sErr } = await admin
    .from('sessions')
    .insert({ user_id: userId, job_id: jobId, status: 'in_progress' })
    .select('*')
    .single();
  if (sErr) return res.status(500).json({ error: sErr.message });

  const rows = generated.map((q, idx) => ({
    session_id: session.id,
    idx,
    text: q.text,
    focus: q.focus,
  }));
  const { data: questions, error: qErr } = await admin
    .from('questions')
    .insert(rows)
    .select('*')
    .order('idx', { ascending: true });
  if (qErr) return res.status(500).json({ error: qErr.message });

  res.status(201).json({ session, questions });
});

/** Full session detail: job, questions, and any scored answers. */
router.get('/:id', async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const { data: session, error } = await admin
    .from('sessions')
    .select('*, job:jobs(*)')
    .eq('id', req.params.id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const { data: questions } = await admin
    .from('questions')
    .select('*')
    .eq('session_id', session.id)
    .order('idx', { ascending: true });

  const { data: scores } = await admin
    .from('scores')
    .select('*')
    .eq('session_id', session.id);

  res.json({ session, questions: questions ?? [], scores: scores ?? [] });
});

/** Submit and score an answer to one question. */
router.post('/:id/answers', async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const sessionId = req.params.id;
  const { question_id, answer_text } = req.body ?? {};
  if (typeof question_id !== 'string' || typeof answer_text !== 'string') {
    return res.status(400).json({ error: 'question_id and answer_text are required' });
  }

  const { data: session } = await admin
    .from('sessions')
    .select('id, user_id, job:jobs(title, description)')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const { data: question } = await admin
    .from('questions')
    .select('*')
    .eq('id', question_id)
    .eq('session_id', sessionId)
    .maybeSingle();
  if (!question) return res.status(404).json({ error: 'Question not found' });

  const job = (session as any).job as { title: string; description: string };

  let scored;
  try {
    scored = await scoreAnswer({
      jobTitle: job.title,
      jobDescription: job.description,
      question: question.text,
      focus: question.focus as Competency,
      answer: answer_text,
    });
  } catch (e) {
    return res.status(502).json({ error: `Scoring failed: ${(e as Error).message}` });
  }

  const { data: score, error: scoreErr } = await admin
    .from('scores')
    .upsert(
      {
        session_id: sessionId,
        question_id,
        answer_text,
        ...scored,
      },
      { onConflict: 'question_id' },
    )
    .select('*')
    .single();
  if (scoreErr) return res.status(500).json({ error: scoreErr.message });

  // next_index = how many questions remain unanswered after this one.
  const { count: answered } = await admin
    .from('scores')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', sessionId);
  const { count: total } = await admin
    .from('questions')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', sessionId);

  const next_index = (answered ?? 0) >= (total ?? 0) ? null : (answered ?? 0);
  res.status(201).json({ score, next_index });
});

/** Finish a session: compute the hire-readiness report and store it. */
router.post('/:id/complete', async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const sessionId = req.params.id;

  const { data: session } = await admin
    .from('sessions')
    .select('id, user_id, status, job:jobs(title)')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const { data: questions } = await admin
    .from('questions')
    .select('*')
    .eq('session_id', sessionId)
    .order('idx', { ascending: true });
  const { data: scores } = await admin.from('scores').select('*').eq('session_id', sessionId);

  const byQuestion = new Map<string, any>((scores ?? []).map((s: any) => [s.question_id, s]));
  const answers = (questions ?? []).map((q: any) => {
    const s = byQuestion.get(q.id);
    const rubric: RubricScore = {
      technical_relevance: s?.technical_relevance ?? 0,
      communication_clarity: s?.communication_clarity ?? 0,
      problem_solving_depth: s?.problem_solving_depth ?? 0,
      role_fit: s?.role_fit ?? 0,
    };
    return {
      question: q.text,
      answer: s?.answer_text ?? '',
      scores: rubric,
      feedback: s?.feedback ?? 'Not answered.',
    };
  });

  const job = (session as any).job as { title: string };
  const report = await generateReport({ jobTitle: job.title, answers });

  const { data: updated, error } = await admin
    .from('sessions')
    .update({ status: 'completed', report, completed_at: new Date().toISOString() })
    .eq('id', sessionId)
    .select('*, job:jobs(*)')
    .single();
  if (error) return res.status(500).json({ error: error.message });

  res.json({ session: updated });
});

export default router;
