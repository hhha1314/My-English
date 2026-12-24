import type { ReviewGrade } from './types';

const DAY = 24 * 60 * 60 * 1000;

export interface ReviewState {
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  wrongCount: number;
}

export interface ReviewOutcome extends ReviewState {
  nextReviewAt: number;
}

export function nextReview(state: ReviewState, grade: ReviewGrade, now = Date.now()): ReviewOutcome {
  let { interval, ease, reps, lapses, wrongCount } = state;
  ease = ease || 2.5;

  if (grade === 'again') {
    reps = 0;
    interval = 0;
    lapses += 1;
    wrongCount += 1;
  } else if (grade === 'hard') {
    reps += 1;
    interval = interval >= 1 ? Math.max(1, Math.round(interval * 1.2)) : 1;
    ease = Math.max(1.3, ease - 0.15);
  } else if (grade === 'good') {
    reps += 1;
    interval = intervalFor(reps, interval, ease);
  } else {
    reps += 1;
    interval = intervalFor(reps, interval, ease) + 1;
    ease = Math.min(3, ease + 0.15);
  }

  return {
    interval,
    ease: Math.round(ease * 100) / 100,
    reps,
    lapses,
    wrongCount,
    nextReviewAt: now + interval * DAY,
  };
}

function intervalFor(reps: number, interval: number, ease: number): number {
  if (reps === 1) return 1;
  if (reps === 2) return 3;
  return Math.max(1, Math.round(interval * ease));
}
