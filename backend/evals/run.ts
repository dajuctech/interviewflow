// ----------------------------------------------------------------------------
// Offline-runnable evaluation harness for the interview AI.
//
// It exercises the real question-generation, scoring and report functions
// against a small, hand-written case set and asserts quality properties:
// the interview has a sensible shape, scoring separates a strong answer from a
// weak one, and the report numbers stay in range.
//
// Runs with NO API key (deterministic offline generators) so it is safe in CI.
// If OPENAI_API_KEY is set it evaluates the live model instead — the same
// structural checks apply, which is exactly how you'd catch a prompt or model
// regression.
//
//   npm run eval            # from the backend workspace (or: npm run eval -w @interviewflow/backend)
// ----------------------------------------------------------------------------
import { COMPETENCIES, type Competency } from '@interviewflow/shared';
import { generateQuestions, generateReport, scoreAnswer } from '../src/services/openai.service.js';
import { CASES, type EvalCase } from './cases.js';

const USE_OPENAI = !!process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('sk-placeholder');

interface Check {
  label: string;
  hard: boolean;
  pass: boolean;
  detail?: string;
}

const rubricSum = (s: Record<Competency, number>) =>
  COMPETENCIES.reduce((acc, c) => acc + s[c], 0);

async function runCase(c: EvalCase): Promise<Check[]> {
  const checks: Check[] = [];
  const hard = (label: string, pass: boolean, detail?: string) =>
    checks.push({ label, hard: true, pass, detail });
  const soft = (label: string, pass: boolean, detail?: string) =>
    checks.push({ label, hard: false, pass, detail });

  const questions = await generateQuestions(c.job);

  // ---- structure (hard) ----
  hard('generates 5–8 questions', questions.length >= 5 && questions.length <= 8, `got ${questions.length}`);
  hard(
    'every question has text and a valid focus',
    questions.every((q) => q.text.trim().length > 0 && (COMPETENCIES as readonly string[]).includes(q.focus)),
  );
  const distinct = new Set(questions.map((q) => q.focus)).size;
  hard('covers ≥3 competencies', distinct >= 3, `${distinct} distinct`);

  // ---- shape (soft) ----
  const first = questions[0]?.text.toLowerCase() ?? '';
  soft('opens with an introduction', /yourself|background|introduce|get started/.test(first));
  soft('closes on role fit', questions[questions.length - 1]?.focus === 'role_fit');
  if (c.job.company) {
    soft(
      `mentions the company (${c.job.company})`,
      questions.some((q) => q.text.includes(c.job.company as string)),
    );
  }
  const blob = questions.map((q) => q.text.toLowerCase()).join(' ');
  soft(
    'reflects a job/CV keyword',
    c.expectKeywords.some((k) => blob.includes(k)),
    `looked for: ${c.expectKeywords.join(', ')}`,
  );

  // ---- scoring (hard) ----
  const probe = { jobTitle: c.job.title, jobDescription: c.job.description, question: questions[0].text, focus: c.focus };
  const strong = await scoreAnswer({ ...probe, answer: c.strongAnswer });
  const weak = await scoreAnswer({ ...probe, answer: c.weakAnswer });
  const inRange = (s: typeof strong) => COMPETENCIES.every((k) => s[k] >= 0 && s[k] <= 10);
  hard('scores stay within 0–10', inRange(strong) && inRange(weak));
  hard(
    'strong answer outscores weak answer',
    rubricSum(strong) > rubricSum(weak),
    `${rubricSum(strong)} vs ${rubricSum(weak)}`,
  );

  // ---- report (hard) ----
  const answers = questions.slice(0, 3).map((q) => ({
    question: q.text,
    answer: c.strongAnswer,
    scores: {
      technical_relevance: strong.technical_relevance,
      communication_clarity: strong.communication_clarity,
      problem_solving_depth: strong.problem_solving_depth,
      role_fit: strong.role_fit,
    },
    feedback: strong.feedback,
  }));
  const report = await generateReport({ jobTitle: c.job.title, answers });
  hard('report overall is 0–100', report.overall >= 0 && report.overall <= 100, `${report.overall}`);
  hard('report has a 4-competency breakdown', report.breakdown.length === 4);
  hard(
    'report readiness is a valid band',
    ['strong_hire', 'hire', 'borderline', 'no_hire'].includes(report.readiness),
    report.readiness,
  );

  return checks;
}

async function main() {
  console.log(`InterviewFlow evals — mode: ${USE_OPENAI ? 'OpenAI (live model)' : 'offline (deterministic)'}\n`);

  let hardFailures = 0;
  let softFailures = 0;

  for (const c of CASES) {
    console.log(`▸ ${c.name}`);
    let checks: Check[];
    try {
      checks = await runCase(c);
    } catch (err) {
      console.log(`  ✗ threw: ${(err as Error).message}\n`);
      hardFailures++;
      continue;
    }
    for (const ch of checks) {
      const mark = ch.pass ? '✓' : ch.hard ? '✗' : '⚠';
      const tag = ch.hard ? '' : ' (soft)';
      const detail = ch.detail && !ch.pass ? ` — ${ch.detail}` : '';
      console.log(`  ${mark} ${ch.label}${tag}${detail}`);
      if (!ch.pass) {
        if (ch.hard) hardFailures++;
        else softFailures++;
      }
    }
    console.log('');
  }

  console.log('─'.repeat(48));
  console.log(`Hard failures: ${hardFailures}   Soft warnings: ${softFailures}`);

  if (hardFailures > 0) {
    console.error('\nEval FAILED: one or more hard checks did not pass.');
    process.exit(1);
  }
  console.log('\nEval passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
