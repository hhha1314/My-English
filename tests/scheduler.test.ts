import { describe, expect, it } from 'vitest';
import { nextReview } from '../src/scheduler';

describe('nextReview（SM-2 简化）', () => {
  const fresh = { interval: 0, ease: 2.5, reps: 0, lapses: 0, wrongCount: 0 };

  it('新句答对后进入复习间隔', () => {
    const r = nextReview(fresh, 'easy', 0);
    expect(r.interval).toBeGreaterThanOrEqual(1);
    expect(r.reps).toBe(1);
    expect(r.nextReviewAt).toBeGreaterThan(0);
  });

  it('答「忘记」会重置间隔并累计错次', () => {
    const r = nextReview({ interval: 5, ease: 2.5, reps: 3, lapses: 1, wrongCount: 2 }, 'again', 0);
    expect(r.reps).toBe(0);
    expect(r.interval).toBe(0);
    expect(r.lapses).toBe(2);
    expect(r.wrongCount).toBe(3);
  });

  it('连续答对间隔递增', () => {
    let s = { ...fresh };
    s = { ...nextReview(s, 'good', 0) };
    s = { ...nextReview(s, 'good', 0) };
    s = { ...nextReview(s, 'good', 0) };
    expect(s.reps).toBe(3);
    expect(s.interval).toBeGreaterThanOrEqual(3);
  });
});
