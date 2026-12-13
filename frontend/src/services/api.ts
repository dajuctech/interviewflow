import { supabase } from '../lib/supabase';
import type {
  AnswerScore,
  InterviewSession,
  Job,
  Profile,
  Question,
  SubmitAnswerResult,
} from '@interviewflow/shared';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await authHeader()),
    ...((options.headers as Record<string, string>) ?? {}),
  };
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    // Stale/expired token — clear the local session so the app returns to login
    // instead of leaving the user stuck on an error screen.
    await supabase.auth.signOut();
  }
  if (res.status === 204) return undefined as T;

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = body?.code;
    throw err;
  }
  return body as T;
}

export interface SessionListItem {
  id: string;
  status: InterviewSession['status'];
  created_at: string;
  completed_at: string | null;
  report: InterviewSession['report'];
  job: { title: string; company: string | null } | null;
}

export interface Usage {
  plan: 'free' | 'pro';
  used: number;
  limit: number | null;
}

export const api = {
  me: () => request<{ profile: Profile }>('/auth/me'),

  // Jobs
  listJobs: () => request<{ jobs: Job[] }>('/jobs'),
  getJob: (id: string) => request<{ job: Job }>(`/jobs/${id}`),
  createJob: (input: { title: string; company?: string; description: string; cv?: string }) =>
    request<{ job: Job }>('/jobs', { method: 'POST', body: JSON.stringify(input) }),
  deleteJob: (id: string) => request<void>(`/jobs/${id}`, { method: 'DELETE' }),

  // Sessions
  listSessions: () => request<{ sessions: SessionListItem[] }>('/sessions'),
  startSession: (jobId: string) =>
    request<{ session: InterviewSession; questions: Question[] }>('/sessions', {
      method: 'POST',
      body: JSON.stringify({ job_id: jobId }),
    }),
  getSession: (id: string) =>
    request<{
      session: InterviewSession & { job: Job };
      questions: Question[];
      scores: AnswerScore[];
    }>(`/sessions/${id}`),
  submitAnswer: (sessionId: string, questionId: string, answerText: string) =>
    request<SubmitAnswerResult>(`/sessions/${sessionId}/answers`, {
      method: 'POST',
      body: JSON.stringify({ question_id: questionId, answer_text: answerText }),
    }),
  completeSession: (id: string) =>
    request<{ session: InterviewSession & { job: Job } }>(`/sessions/${id}/complete`, {
      method: 'POST',
    }),

  // Billing
  usage: () => request<Usage>('/billing/usage'),
  upgrade: () => request<{ plan: 'pro' }>('/billing/upgrade', { method: 'POST' }),
  downgrade: () => request<{ plan: 'free' }>('/billing/downgrade', { method: 'POST' }),
};
