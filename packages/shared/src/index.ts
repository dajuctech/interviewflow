// Shared domain types for InterviewFlow — used by both backend and frontend.

/** The four rubric competencies every answer is scored against (0-10 each). */
export const COMPETENCIES = [
  'technical_relevance',
  'communication_clarity',
  'problem_solving_depth',
  'role_fit',
] as const;

export type Competency = (typeof COMPETENCIES)[number];

export const COMPETENCY_LABELS: Record<Competency, string> = {
  technical_relevance: 'Technical Relevance',
  communication_clarity: 'Communication Clarity',
  problem_solving_depth: 'Problem-Solving Depth',
  role_fit: 'Role Fit',
};

export type Plan = 'free' | 'pro';

export interface Profile {
  id: string;
  email: string;
  plan: Plan;
  created_at: string;
}

export interface Job {
  id: string;
  user_id: string;
  title: string;
  company: string | null;
  description: string;
  /** The candidate's CV / résumé text, used to tailor questions (optional). */
  cv?: string | null;
  created_at: string;
}

export type SessionStatus = 'in_progress' | 'completed';

export interface InterviewSession {
  id: string;
  user_id: string;
  job_id: string;
  status: SessionStatus;
  created_at: string;
  completed_at: string | null;
  /** Populated once the session is completed. */
  report?: SessionReport | null;
}

export interface Question {
  id: string;
  session_id: string;
  idx: number;
  text: string;
  /** The competency this question most directly probes. */
  focus: Competency;
}

export interface RubricScore {
  technical_relevance: number;
  communication_clarity: number;
  problem_solving_depth: number;
  role_fit: number;
}

export interface AnswerScore extends RubricScore {
  id: string;
  session_id: string;
  question_id: string;
  answer_text: string;
  /** Concise, specific feedback on the answer. */
  feedback: string;
  /** A good adaptive follow-up question the interviewer could ask next. */
  follow_up: string;
  created_at: string;
}

export interface CompetencyBreakdown {
  competency: Competency;
  score: number; // 0-10 average
}

export interface SessionReport {
  overall: number; // 0-100 hire-readiness score
  readiness: 'strong_hire' | 'hire' | 'borderline' | 'no_hire';
  summary: string;
  strengths: string[];
  weaknesses: string[];
  breakdown: CompetencyBreakdown[];
}

// ---- API request/response contracts ----

export interface GenerateQuestionsResult {
  session: InterviewSession;
  questions: Question[];
}

export interface SubmitAnswerBody {
  answer_text: string;
}

export interface SubmitAnswerResult {
  score: AnswerScore;
  /** Zero-based index of the next unanswered question, or null if finished. */
  next_index: number | null;
}

/** Maps a 0-100 overall score to a readiness band. */
export function readinessFromScore(overall: number): SessionReport['readiness'] {
  if (overall >= 85) return 'strong_hire';
  if (overall >= 70) return 'hire';
  if (overall >= 50) return 'borderline';
  return 'no_hire';
}

export const READINESS_LABELS: Record<SessionReport['readiness'], string> = {
  strong_hire: 'Strong Hire',
  hire: 'Hire',
  borderline: 'Borderline',
  no_hire: 'Not Yet',
};
