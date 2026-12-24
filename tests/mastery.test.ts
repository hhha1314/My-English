import { describe, expect, it } from 'vitest';
import {
  countByMastery,
  filterByMastery,
  filterUnsetMastery,
  isMasteryLevel,
  MASTERY_LEVELS,
  masteryLabel,
} from '../src/sentenceState';
import { normalizeSentence } from '../src/backup';
import type { Sentence } from '../src/types';

function make(overrides: Partial<Sentence> = {}): Sentence {
  return {
    id: 1,
    zh: '你好',
    en: 'Hello',
    category: '其他',
    note: '',
    createdAt: 0,
    updatedAt: 0,
    interval: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    wrongCount: 0,
    nextReviewAt: 0,
    links: [],
    ...overrides,
  };
}

describe('V1.4 掌握程度', () => {
  it('MASTERY_LEVELS / isMasteryLevel / masteryLabel', () => {
    expect(MASTERY_LEVELS).toEqual(['unfamiliar', 'basic', 'mastered']);
    expect(isMasteryLevel('basic')).toBe(true);
    expect(isMasteryLevel('x')).toBe(false);
    expect(masteryLabel('unfamiliar')).toBe('不熟悉');
    expect(masteryLabel('basic')).toBe('基本掌握');
    expect(masteryLabel('mastered')).toBe('熟练掌握');
  });

  it('filterByMastery / filterUnsetMastery', () => {
    const list = [
      make({ id: 1, mastery: 'unfamiliar' }),
      make({ id: 2, mastery: 'basic' }),
      make({ id: 3, mastery: 'mastered' }),
      make({ id: 4 }),
    ];
    expect(filterByMastery(list, 'basic').map((s) => s.id)).toEqual([2]);
    expect(filterUnsetMastery(list).map((s) => s.id)).toEqual([4]);
  });

  it('countByMastery 统计', () => {
    const list = [
      make({ id: 1, mastery: 'unfamiliar' }),
      make({ id: 2, mastery: 'basic' }),
      make({ id: 3, mastery: 'basic' }),
      make({ id: 4, mastery: 'mastered' }),
      make({ id: 5 }),
      make({ id: 6 }),
    ];
    expect(countByMastery(list)).toEqual({ unset: 2, unfamiliar: 1, basic: 2, mastered: 1 });
  });

  it('备份恢复保留 mastery；旧备份缺失时视为未设置', () => {
    const s = normalizeSentence({ zh: '你好', en: 'Hello', mastery: 'basic', id: 7 });
    expect(s!.mastery).toBe('basic');
    const old = normalizeSentence({ zh: '你好', en: 'Hello' });
    expect(old!.mastery).toBeUndefined();
    const round = normalizeSentence(JSON.parse(JSON.stringify(s)));
    expect(round!.mastery).toBe('basic');
  });
});
