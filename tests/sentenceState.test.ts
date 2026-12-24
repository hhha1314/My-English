import { describe, expect, it } from 'vitest';
import { filterNewDue, filterReviewDue, isNewSentence } from '../src/sentenceState';
import type { Sentence } from '../src/types';

function make(overrides: Partial<Sentence>): Sentence {
  return {
    id: 1,
    zh: 'x',
    en: 'x',
    category: 'c',
    note: '',
    createdAt: 0,
    updatedAt: 0,
    interval: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    wrongCount: 0,
    nextReviewAt: 0,
    ...overrides,
  };
}

describe('sentenceState（新句与到期句区分）', () => {
  it('新句（reps=0 且 lapses=0）判为新句', () => {
    expect(isNewSentence(make({ reps: 0, lapses: 0 }))).toBe(true);
  });

  it('随时练答错（wrongCount>0）仍属于新句，不进入正式复习', () => {
    expect(isNewSentence(make({ reps: 0, lapses: 0, wrongCount: 3 }))).toBe(true);
  });

  it('遗忘句（reps=0 但 lapses>0）不得误判为新句', () => {
    expect(isNewSentence(make({ reps: 0, lapses: 1, wrongCount: 1 }))).toBe(false);
  });

  it('正常复习句（reps>0）不是新句', () => {
    expect(isNewSentence(make({ reps: 1, lapses: 0 }))).toBe(false);
  });

  it('filterNewDue 只返回「到期的新句」', () => {
    const now = 1000;
    const list = [
      make({ id: 1, reps: 0, lapses: 0, nextReviewAt: 500 }),  // 新句到期
      make({ id: 2, reps: 0, lapses: 1, nextReviewAt: 500 }),  // 遗忘句到期
      make({ id: 3, reps: 0, lapses: 0, nextReviewAt: 2000 }), // 新句未到期
      make({ id: 4, reps: 2, lapses: 0, nextReviewAt: 500 }),  // 复习句到期
    ];
    expect(filterNewDue(list, now).map((s) => s.id)).toEqual([1]);
  });

  it('filterReviewDue 返回「已进入复习且到期」的句子（含遗忘句、不含新句）', () => {
    const now = 1000;
    const list = [
      make({ id: 1, reps: 0, lapses: 0, nextReviewAt: 500 }),  // 新句
      make({ id: 2, reps: 0, lapses: 1, nextReviewAt: 500 }),  // 遗忘句
      make({ id: 4, reps: 2, lapses: 0, nextReviewAt: 500 }),  // 正常到期
      make({ id: 5, reps: 3, lapses: 0, nextReviewAt: 2000 }), // 未到期
    ];
    expect(filterReviewDue(list, now).map((s) => s.id).sort()).toEqual([2, 4]);
  });

  it('新句首次正式评分后自动脱离「新句」（reps 或 lapses 变化）', () => {
    const s = make({ id: 1, reps: 0, lapses: 0 });
    expect(isNewSentence(s)).toBe(true);
    expect(isNewSentence({ ...s, reps: 1 })).toBe(false);   // review('good')
    expect(isNewSentence({ ...s, lapses: 1 })).toBe(false); // review('again')
  });

  it('两个队列互斥，且合计等于全部到期句（无重复、无遗漏）', () => {
    const now = 1000;
    const list = [
      make({ id: 1, reps: 0, lapses: 0, nextReviewAt: 500 }),
      make({ id: 2, reps: 0, lapses: 1, nextReviewAt: 500 }),
      make({ id: 3, reps: 0, lapses: 0, nextReviewAt: 2000 }),
      make({ id: 4, reps: 2, lapses: 0, nextReviewAt: 500 }),
      make({ id: 5, reps: 3, lapses: 0, nextReviewAt: 2000 }),
    ];
    const due = list.filter((s) => s.nextReviewAt <= now);
    const newDue = filterNewDue(list, now);
    const reviewDue = filterReviewDue(list, now);
    expect(newDue.length + reviewDue.length).toBe(due.length);
    const overlap = newDue.filter((s) => reviewDue.some((t) => t.id === s.id));
    expect(overlap).toHaveLength(0);
  });
});
