import { describe, expect, it } from 'vitest';
import { readinessFromScore } from '@interviewflow/shared';

describe('readinessFromScore', () => {
  it('maps scores to the correct readiness band', () => {
    expect(readinessFromScore(90)).toBe('strong_hire');
    expect(readinessFromScore(85)).toBe('strong_hire');
    expect(readinessFromScore(84)).toBe('hire');
    expect(readinessFromScore(70)).toBe('hire');
    expect(readinessFromScore(69)).toBe('borderline');
    expect(readinessFromScore(50)).toBe('borderline');
    expect(readinessFromScore(49)).toBe('no_hire');
    expect(readinessFromScore(0)).toBe('no_hire');
  });
});
