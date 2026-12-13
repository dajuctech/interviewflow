import { describe, expect, it } from 'vitest';
import { COMPETENCIES } from '@interviewflow/shared';
import { generateQuestions, generateReport, scoreAnswer } from '../src/services/openai.service.js';

// These exercise the deterministic offline generators (no API key in the test
// env), so assertions can be exact.
const job = {
  title: 'Senior Data Engineer',
  company: 'Acme Analytics',
  description:
    'We need strong Python, Spark and Airflow skills to build batch and streaming data pipelines on AWS. Dimensional data modelling essential.',
  cv: 'Built Airflow pipelines in Python. Experience with Spark on AWS and dimensional data modelling.',
};

describe('offline question generation', () => {
  it('produces a 6–8 question arc', async () => {
    const qs = await generateQuestions(job);
    expect(qs.length).toBeGreaterThanOrEqual(6);
    expect(qs.length).toBeLessThanOrEqual(8);
    for (const q of qs) {
      expect(q.text.length).toBeGreaterThan(0);
      expect(COMPETENCIES).toContain(q.focus);
    }
  });

  it('opens with an introduction and closes on fit', async () => {
    const qs = await generateQuestions(job);
    expect(qs[0].text.toLowerCase()).toContain('about yourself');
    expect(qs[qs.length - 1].focus).toBe('role_fit');
  });

  it('asks about the company when one is provided', async () => {
    const qs = await generateQuestions(job);
    expect(qs.some((q) => q.text.includes('Acme Analytics'))).toBe(true);
  });

  it('covers all four competencies', async () => {
    const qs = await generateQuestions(job);
    const focuses = new Set(qs.map((q) => q.focus));
    for (const c of COMPETENCIES) expect(focuses.has(c)).toBe(true);
  });

  it('incorporates CV keywords when a CV is provided', async () => {
    const qs = await generateQuestions(job);
    const cvQuestion = qs[2].text.toLowerCase();
    expect(/airflow|spark|python|modelling|pipelines/.test(cvQuestion)).toBe(true);
  });
});

describe('offline scoring', () => {
  const base = {
    jobTitle: job.title,
    jobDescription: job.description,
    question: 'Tell me about your Spark experience.',
    focus: 'technical_relevance' as const,
  };

  it('clamps every competency score to 0–10', async () => {
    const s = await scoreAnswer({ ...base, answer: 'word '.repeat(500) });
    for (const c of COMPETENCIES) {
      expect(s[c]).toBeGreaterThanOrEqual(0);
      expect(s[c]).toBeLessThanOrEqual(10);
    }
  });

  it('scores a detailed, relevant answer higher than an empty one', async () => {
    const weak = await scoreAnswer({ ...base, answer: '' });
    const strong = await scoreAnswer({
      ...base,
      answer:
        'I built Spark streaming pipelines in Python on AWS, modelling data in SQL and tuning Airflow jobs over three years.',
    });
    expect(strong.technical_relevance).toBeGreaterThan(weak.technical_relevance);
  });

  it('returns feedback and a follow-up question', async () => {
    const s = await scoreAnswer({ ...base, answer: 'Some answer about pipelines.' });
    expect(s.feedback.length).toBeGreaterThan(0);
    expect(s.follow_up.length).toBeGreaterThan(0);
  });
});

describe('report aggregation', () => {
  it('averages the breakdown and bounds overall to 0–100', async () => {
    const answers = [
      {
        question: 'q1',
        answer: 'a',
        scores: { technical_relevance: 8, communication_clarity: 6, problem_solving_depth: 7, role_fit: 9 },
        feedback: 'f',
      },
      {
        question: 'q2',
        answer: 'a',
        scores: { technical_relevance: 6, communication_clarity: 8, problem_solving_depth: 5, role_fit: 7 },
        feedback: 'f',
      },
    ];
    const r = await generateReport({ jobTitle: job.title, answers });

    const tr = r.breakdown.find((b) => b.competency === 'technical_relevance')!;
    expect(tr.score).toBe(7); // (8 + 6) / 2

    expect(r.overall).toBeGreaterThanOrEqual(0);
    expect(r.overall).toBeLessThanOrEqual(100);
    expect(['strong_hire', 'hire', 'borderline', 'no_hire']).toContain(r.readiness);
    expect(r.strengths.length).toBeGreaterThan(0);
    expect(r.weaknesses.length).toBeGreaterThan(0);
  });
});
