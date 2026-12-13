import type { Competency } from '@interviewflow/shared';

export interface EvalJob {
  title: string;
  company?: string | null;
  description: string;
  cv?: string | null;
}

export interface EvalCase {
  name: string;
  job: EvalJob;
  /** A strong, on-topic answer and a weak/empty one, used to check scoring separates them. */
  strongAnswer: string;
  weakAnswer: string;
  /** Lowercase keywords we'd hope to see reflected somewhere in the questions. */
  expectKeywords: string[];
  focus: Competency;
}

export const CASES: EvalCase[] = [
  {
    name: 'Senior Data Engineer',
    focus: 'technical_relevance',
    job: {
      title: 'Senior Data Engineer',
      company: 'Acme Analytics',
      description:
        'We need strong Python, Spark and Airflow skills to build batch and streaming data pipelines on AWS. ' +
        'Dimensional data modelling and SQL performance tuning are essential. You will own data quality and reliability.',
      cv:
        'Built and operated Airflow pipelines in Python for 4 years. Spark on AWS EMR for streaming. ' +
        'Designed dimensional models and tuned SQL warehouses at a fintech.',
    },
    strongAnswer:
      'At my last role I owned the Spark streaming pipeline in Python on AWS. I redesigned the dimensional model, ' +
      'added data-quality checks in Airflow, and cut nightly batch runtime by 40% by tuning partition strategy and SQL.',
    weakAnswer: 'I have done some data stuff. It was fine.',
    expectKeywords: ['python', 'spark', 'airflow', 'pipelines', 'modelling'],
  },
  {
    name: 'Product Marketing Manager',
    focus: 'communication_clarity',
    job: {
      title: 'Product Marketing Manager',
      company: 'Brightwave',
      description:
        'Own positioning and messaging for our B2B SaaS platform. Partner with sales on enablement, run competitive ' +
        'analysis, and lead go-to-market launches. Strong storytelling and cross-functional communication required.',
      cv:
        'Led go-to-market for three SaaS launches. Built sales enablement decks and ran win/loss and competitive ' +
        'analysis. Background in storytelling and customer research.',
    },
    strongAnswer:
      'I led the go-to-market for our analytics launch: I built the positioning from customer interviews, ran a ' +
      'competitive analysis, created the enablement deck for sales, and we beat the pipeline target by 25% in the first quarter.',
    weakAnswer: 'I did marketing things and talked to people.',
    expectKeywords: ['positioning', 'messaging', 'launch', 'competitive', 'enablement'],
  },
];
