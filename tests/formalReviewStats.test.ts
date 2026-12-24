import { describe, expect, it } from 'vitest';
import { appendReviewDaily, localDateKey, normalizeReviewDaily } from '../src/reviewLog';
import { computeFormalReviewStats } from '../src/reviewStats';
import { buildFormalReviewUpdate, practiceUpdate } from '../src/sentenceState';
import { normalizeSentence } from '../src/backup';
import type { ReviewDailyLog, Sentence } from '../src/types';

function make(overrides: Partial<Sentence> = {}): Sentence {
  return {
    id: 1,
    zh: '你好',
    en: 'Hello',
    category: '日常交流',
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

const TODAY = new Date(2026, 11, 23, 12, 0, 0).getTime();
const YESTERDAY = new Date(2026, 11, 22, 12, 0, 0).getTime();
const EIGHT_DAYS_AGO = new Date(2026, 11, 15, 12, 0, 0).getTime();

describe('复习统计：每日明细记录（reviewLog）', () => {
  it('localDateKey 使用本地日期', () => {
    expect(localDateKey(TODAY)).toBe('2026-12-23');
    expect(localDateKey(EIGHT_DAYS_AGO)).toBe('2026-12-15');
  });

  it('appendReviewDaily 按日期与评分累计，且不改动入参（返回纯对象）', () => {
    const base: ReviewDailyLog = {};
    const once = appendReviewDaily(base, 'good', TODAY);
    expect(base).toEqual({}); // 入参未被修改
    const twice = appendReviewDaily(once, 'again', TODAY);
    const three = appendReviewDaily(twice, 'easy', YESTERDAY);
    expect(three['2026-12-23']).toEqual({ total: 2, again: 1, hard: 0, good: 1, easy: 0 });
    expect(three['2026-12-22']).toEqual({ total: 1, again: 0, hard: 0, good: 0, easy: 1 });
    // 返回的是普通对象（可被 IndexedDB 结构化克隆）
    expect(() => structuredClone(three)).not.toThrow();
  });

  it('normalizeReviewDaily 清洗非法键与负值', () => {
    const clean = normalizeReviewDaily({
      '2026-12-23': { total: 3, again: 1, hard: 0, good: 2, easy: 0 },
      bad: { total: 5 },
      '2026-12-22': { again: -2, good: 1 },
    });
    expect(Object.keys(clean).sort()).toEqual(['2026-12-22', '2026-12-23']);
    expect(clean['2026-12-22']).toEqual({ total: 1, again: 0, hard: 0, good: 1, easy: 0 });
    expect(normalizeReviewDaily(null)).toEqual({});
  });
});

describe('复习统计：computeFormalReviewStats', () => {
  it('空数据时全部为 0 / null，不编造数据', () => {
    const st = computeFormalReviewStats([], 7, TODAY);
    expect(st.totalReviews).toBe(0);
    expect(st.reviewedSentences).toBe(0);
    expect(st.activeDays).toBe(0);
    expect(st.rangeTotal).toBe(0);
    expect(st.accuracy).toBeNull();
    expect(st.gradedTotal).toBe(0);
    expect(st.lastReviewAt).toBeNull();
    expect(st.hasDailyDetail).toBe(false);
    expect(st.daily).toHaveLength(7);
    expect(st.daily.every((p) => p.count === 0)).toBe(true);
  });

  it('累计次数 / 累计句数来自 reviewTotal（旧数据用 reps+lapses 近似）', () => {
    const list = [
      make({ id: 1, reviewTotal: 5 }),
      make({ id: 2, reps: 2, lapses: 1 }), // 旧数据（无 reviewTotal 字段）：近似 3
      make({ id: 3, reviewTotal: 0 }), // 从未正式复习
    ];
    const st = computeFormalReviewStats(list, 7, TODAY);
    expect(st.totalReviews).toBe(8);
    expect(st.reviewedSentences).toBe(2);
  });

  it('最近 7 天 / 30 天每日次数按本地日期统计，跨日期正确', () => {
    const list = [
      make({
        id: 1,
        reviewDaily: {
          '2026-12-23': { total: 3, again: 1, hard: 0, good: 2, easy: 0 },
          '2026-12-22': { total: 2, again: 0, hard: 1, good: 1, easy: 0 },
          '2026-12-15': { total: 5, again: 0, hard: 0, good: 5, easy: 0 },
        },
        lastReviewedAt: TODAY,
      }),
    ];
    const week = computeFormalReviewStats(list, 7, TODAY);
    expect(week.daily).toHaveLength(7);
    expect(week.daily[0].date).toBe('2026-12-17');
    expect(week.daily[6].date).toBe('2026-12-23');
    expect(week.daily[6].count).toBe(3);
    expect(week.daily[5].count).toBe(2);
    expect(week.rangeTotal).toBe(5); // 15 号在 7 天窗口之外
    expect(week.activeDays).toBe(3); // 明细里的日期数：23 / 22 / 15

    const month = computeFormalReviewStats(list, 30, TODAY);
    expect(month.daily).toHaveLength(30);
    expect(month.rangeTotal).toBe(10);
    expect(month.activeDays).toBe(3);
  });

  it('正确率按实际评分计算：非「忘记」占比', () => {
    const list = [
      make({
        id: 1,
        reviewDaily: { '2026-12-23': { total: 5, again: 1, hard: 0, good: 3, easy: 1 } },
      }),
    ];
    const st = computeFormalReviewStats(list, 7, TODAY);
    expect(st.gradedTotal).toBe(5);
    expect(st.accuracy).toBeCloseTo(0.8, 5);
  });

  it('历史数据不足：只有累计没有明细时如实返回（不把累计当明细）', () => {
    const list = [make({ id: 1, reviewTotal: 12, reps: 3, lapses: 1 })];
    const st = computeFormalReviewStats(list, 7, TODAY);
    expect(st.totalReviews).toBe(12);
    expect(st.reviewedSentences).toBe(1);
    expect(st.activeDays).toBe(0);
    expect(st.rangeTotal).toBe(0);
    expect(st.accuracy).toBeNull();
    expect(st.lastReviewAt).toBeNull();
    expect(st.hasDailyDetail).toBe(false);
  });

  it('最近复习时间取各句 lastReviewedAt 的最大值', () => {
    const list = [make({ id: 1, lastReviewedAt: YESTERDAY }), make({ id: 2, lastReviewedAt: TODAY })];
    expect(computeFormalReviewStats(list, 7, TODAY).lastReviewAt).toBe(TODAY);
  });
});

describe('复习统计：不影响 SM-2 / 不影响练习口径', () => {
  it('buildFormalReviewUpdate 只新增明细字段，SM-2 与原口径不变', () => {
    const s = make({ reps: 2, lapses: 1, interval: 3, ease: 2.5, wrongCount: 0, reviewTotal: 5 });
    const patch = buildFormalReviewUpdate(s, 'good', TODAY);
    expect(patch.reps).toBe(3);
    expect(patch.interval).toBeGreaterThan(0);
    expect(patch.reviewTotal).toBe(6);
    expect(patch.lastReviewedAt).toBe(TODAY);
    expect(patch.reviewDaily?.['2026-12-23']).toEqual({ total: 1, again: 0, hard: 0, good: 1, easy: 0 });
    // 不修改原对象
    expect(s.reviewDaily).toBeUndefined();
    expect(() => structuredClone(patch)).not.toThrow();
  });

  it('同一句同日多次复习累积到同一天；跨日分别累计', () => {
    const s = make({ reviewTotal: 0 });
    const first = buildFormalReviewUpdate(s, 'good', TODAY);
    const s2 = make({ ...s, reviewTotal: first.reviewTotal, reviewDaily: first.reviewDaily, lastReviewedAt: first.lastReviewedAt });
    const second = buildFormalReviewUpdate(s2, 'again', TODAY);
    expect(second.reviewDaily?.['2026-12-23'].total).toBe(2);
    expect(second.reviewDaily?.['2026-12-23'].again).toBe(1);
    const s3 = make({ ...s2, reviewTotal: second.reviewTotal, reviewDaily: second.reviewDaily });
    const third = buildFormalReviewUpdate(s3, 'easy', YESTERDAY);
    expect(Object.keys(third.reviewDaily ?? {}).sort()).toEqual(['2026-12-22', '2026-12-23']);
  });

  it('practiceUpdate 绝不写 reviewTotal / reviewDaily / lastReviewedAt', () => {
    for (const g of ['again', 'hard', 'good', 'easy'] as const) {
      for (const src of ['quick', 'wrong'] as const) {
        const patch = practiceUpdate(1, g, src);
        expect('reviewTotal' in patch).toBe(false);
        expect('reviewDaily' in patch).toBe(false);
        expect('lastReviewedAt' in patch).toBe(false);
      }
    }
  });
});

describe('复习统计：备份兼容', () => {
  it('导出/恢复保留 reviewDaily 与 lastReviewedAt', () => {
    const s = normalizeSentence({
      zh: '你好',
      en: 'Hello',
      reviewTotal: 5,
      lastReviewedAt: TODAY,
      reviewDaily: { '2026-12-23': { total: 2, again: 1, hard: 0, good: 1, easy: 0 } },
    });
    expect(s).not.toBeNull();
    expect(s!.lastReviewedAt).toBe(TODAY);
    expect(s!.reviewDaily?.['2026-12-23'].good).toBe(1);
    const round = normalizeSentence(JSON.parse(JSON.stringify(s)));
    expect(round!.reviewDaily).toEqual(s!.reviewDaily);
    expect(round!.lastReviewedAt).toBe(TODAY);
  });

  it('旧备份没有新字段时不报错、不产生空明细', () => {
    const legacy = normalizeSentence({ zh: '你好', en: 'Hello', reps: 2, lapses: 1 });
    expect(legacy).not.toBeNull();
    expect(legacy!.reviewDaily).toBeUndefined();
    expect(legacy!.lastReviewedAt).toBeUndefined();
  });
});
