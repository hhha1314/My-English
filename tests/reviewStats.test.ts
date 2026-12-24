import { describe, expect, it } from 'vitest';
import {
  buildFormalReviewUpdate,
  computeStudyStats,
  formalReviewCount,
  isMasteredSentence,
  nextFormalReviewTotal,
  practiceUpdate,
} from '../src/sentenceState';
import { normalizeSentence } from '../src/backup';
import type { ReviewGrade, Sentence } from '../src/types';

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

describe('P2-03 复习统计', () => {
  it('已掌握：仅 reps>=3 且不在错句本（wrongCount===0）', () => {
    expect(isMasteredSentence(make({ reps: 3, wrongCount: 0 }))).toBe(true);
    expect(isMasteredSentence(make({ reps: 3, wrongCount: 1 }))).toBe(false);
    expect(isMasteredSentence(make({ reps: 2, wrongCount: 0 }))).toBe(false);
    expect(isMasteredSentence(make({ reps: 0, wrongCount: 0 }))).toBe(false);
  });

  it('formalReviewCount：有 reviewTotal 用字段，旧数据缺失时用 reps+lapses', () => {
    expect(formalReviewCount(make({ reviewTotal: 7, reps: 2, lapses: 1 }))).toBe(7);
    expect(formalReviewCount(make({ reviewTotal: 0, reps: 5, lapses: 2 }))).toBe(0);
    expect(formalReviewCount(make({ reps: 2, lapses: 1 }))).toBe(3);
    expect(nextFormalReviewTotal(make({ reps: 2, lapses: 1 }))).toBe(4);
  });

  it('四种正式评分（again/hard/good/easy）均使 reviewTotal +1', () => {
    const grades: ReviewGrade[] = ['again', 'hard', 'good', 'easy'];
    const withField = make({ reps: 2, lapses: 1, reviewTotal: 5 });
    const legacy = make({ reps: 2, lapses: 1 });
    for (const g of grades) {
      expect(buildFormalReviewUpdate(withField, g, 1000).reviewTotal).toBe(6);
      expect(buildFormalReviewUpdate(legacy, g, 1000).reviewTotal).toBe(4);
    }
  });

  it('正式复习仍更新 SM-2 字段（未修改算法）', () => {
    const s = make({ reps: 2, lapses: 1, interval: 3, ease: 2.5, wrongCount: 0, reviewTotal: 5 });
    const again = buildFormalReviewUpdate(s, 'again', 1000);
    expect(again.reps).toBe(0);
    expect(again.interval).toBe(0);
    expect(again.lapses).toBe(2);
    expect(again.wrongCount).toBe(1);
    expect(again.nextReviewAt).toBe(1000);
    const good = buildFormalReviewUpdate(s, 'good', 1000);
    expect(good.reps).toBe(3);
    expect(good.interval).toBeGreaterThan(0);
  });

  it('practiceUpdate 绝不增加 reviewTotal', () => {
    const grades: ReviewGrade[] = ['again', 'hard', 'good', 'easy'];
    const sources = ['quick', 'wrong'] as const;
    for (const g of grades) {
      for (const src of sources) {
        const patch = practiceUpdate(3, g, src);
        expect('reviewTotal' in patch).toBe(false);
      }
    }
  });

  it('错句本清除后，reps>=3 且不在错句本才计入已掌握', () => {
    const inWrongBook = make({ reps: 3, wrongCount: 1 });
    expect(isMasteredSentence(inWrongBook)).toBe(false);
    expect(isMasteredSentence({ ...inWrongBook, wrongCount: 0 })).toBe(true);
  });

  it('computeStudyStats：首页/我的统一口径且数量正确', () => {
    const today = new Date(2026, 11, 23, 12, 0, 0).getTime();
    const yesterday = new Date(2026, 11, 22, 12, 0, 0).getTime();
    const list = [
      // 新句 + 今日新增
      make({ id: 1, reps: 0, lapses: 0, wrongCount: 0, nextReviewAt: today - 1000, createdAt: today, reviewTotal: 0 }),
      // 到期正式复习句
      make({ id: 2, reps: 1, lapses: 0, wrongCount: 0, nextReviewAt: today - 1000, createdAt: yesterday, reviewTotal: 4 }),
      // 已掌握、未到期
      make({ id: 3, reps: 3, lapses: 0, wrongCount: 0, nextReviewAt: today + 86400000, createdAt: yesterday, reviewTotal: 6 }),
      // reps>=3 但在错句本 → 不算已掌握；到期
      make({ id: 4, reps: 3, lapses: 0, wrongCount: 2, nextReviewAt: today - 1000, createdAt: yesterday, reviewTotal: 5 }),
      // 旧数据无 reviewTotal → 近似 reps+lapses = 3；未到期
      make({ id: 5, reps: 2, lapses: 1, wrongCount: 0, nextReviewAt: today + 86400000, createdAt: yesterday }),
    ];
    const st = computeStudyStats(list, today);
    expect(st.total).toBe(5);
    expect(st.mastered).toBe(1);
    expect(st.wrong).toBe(1);
    expect(st.newCount).toBe(1);
    expect(st.reviewDueCount).toBe(2);
    expect(st.todayNew).toBe(1);
    expect(st.formalReviewTotal).toBe(18);
    // 新句与到期复习互斥，合计等于全部到期句
    const due = list.filter((s) => s.nextReviewAt <= today).length;
    expect(st.newCount + st.reviewDueCount).toBe(due);
  });

  it('备份恢复保留 reviewTotal，旧备份无该字段仍可正常恢复', () => {
    const raw = {
      id: 1,
      zh: '你好',
      en: 'Hello',
      category: '日常交流',
      note: '',
      createdAt: 1000,
      updatedAt: 1000,
      interval: 3,
      ease: 2.5,
      reps: 2,
      lapses: 1,
      wrongCount: 0,
      nextReviewAt: 2000,
      reviewTotal: 7,
    };
    const s = normalizeSentence(raw);
    expect(s).not.toBeNull();
    expect(s!.reviewTotal).toBe(7);
    const legacy = normalizeSentence({ zh: '你好', en: 'Hello', reps: 2, lapses: 1 });
    expect(legacy).not.toBeNull();
    expect(legacy!.reviewTotal).toBeUndefined();
    expect(formalReviewCount(legacy!)).toBe(3);
    const roundtrip = normalizeSentence(JSON.parse(JSON.stringify(s)));
    expect(roundtrip!.reviewTotal).toBe(7);
  });
});
