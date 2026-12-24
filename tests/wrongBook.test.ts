import { describe, expect, it } from 'vitest';
import { filterWrong, isWrongSentence, nextWrongCount, practiceUpdate } from '../src/sentenceState';
import { nextReview } from '../src/scheduler';
import type { Sentence } from '../src/types';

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

describe('错句本（P2-02）状态规则', () => {
  it('isWrongSentence / filterWrong 只看 wrongCount > 0', () => {
    expect(isWrongSentence(make({ wrongCount: 1 }))).toBe(true);
    expect(isWrongSentence(make({ wrongCount: 0 }))).toBe(false);
    expect(filterWrong([make({ id: 1, wrongCount: 0 }), make({ id: 2, wrongCount: 2 })])).toHaveLength(1);
    expect(filterWrong([])).toEqual([]);
  });

  it('Forgot：错句本与随机/分类都使错误次数 +1', () => {
    expect(nextWrongCount(2, 'again', 'wrong')).toBe(3);
    expect(nextWrongCount(2, 'again', 'quick')).toBe(3);
    expect(nextWrongCount(0, 'again', 'wrong')).toBe(1);
  });

  it('Difficult：保持错误次数不变', () => {
    expect(nextWrongCount(3, 'hard', 'wrong')).toBe(3);
    expect(nextWrongCount(3, 'hard', 'quick')).toBe(3);
  });

  it('Good/Easy：只有错句本模式下清零', () => {
    expect(nextWrongCount(2, 'good', 'wrong')).toBe(0);
    expect(nextWrongCount(2, 'easy', 'wrong')).toBe(0);
    expect(nextWrongCount(2, 'good', 'quick')).toBe(2);
    expect(nextWrongCount(2, 'easy', 'quick')).toBe(2);
    // 默认 source=quick（保持原有 practice 调用兼容）
    expect(nextWrongCount(2, 'good')).toBe(2);
  });

  it('practiceUpdate 只写 updatedAt / wrongCount，不触碰 SM-2 字段', () => {
    const p = practiceUpdate(2, 'again', 'wrong');
    expect(Object.keys(p).sort()).toEqual(['updatedAt', 'wrongCount']);
    expect(p).not.toHaveProperty('reps');
    expect(p).not.toHaveProperty('interval');
    expect(p).not.toHaveProperty('ease');
    expect(p).not.toHaveProperty('lapses');
    expect(p).not.toHaveProperty('nextReviewAt');
    expect(p).not.toHaveProperty('links');
    expect(p).not.toHaveProperty('id');

    const q = practiceUpdate(2, 'good', 'quick');
    expect(Object.keys(q)).toEqual(['updatedAt']);
  });

  it('随机/分类答对不清零：quick 来源 Good/Easy 不产生 wrongCount 写入', () => {
    const q1 = practiceUpdate(2, 'good', 'quick');
    expect(q1.wrongCount).toBeUndefined();
    const q2 = practiceUpdate(2, 'easy', 'quick');
    expect(q2.wrongCount).toBeUndefined();
  });

  it('正式复习行为不变：nextReview 不因答对清除 wrongCount', () => {
    const state = { interval: 3, ease: 2.5, reps: 2, lapses: 1, wrongCount: 2 };
    expect(nextReview(state, 'good', 0).wrongCount).toBe(2);
    expect(nextReview(state, 'easy', 0).wrongCount).toBe(2);
    expect(nextReview(state, 'hard', 0).wrongCount).toBe(2);
    expect(nextReview(state, 'again', 0).wrongCount).toBe(3);
  });

  it('错句本清除后不再出现，「再来一组」按最新 wrongCount>0 重建', () => {
    const list = [
      make({ id: 1, wrongCount: 2 }),
      make({ id: 2, wrongCount: 1 }),
      make({ id: 3, wrongCount: 0 }),
    ];
    // 错句模式 Good：id=1 清零；id=2 仍错
    const afterGood = list.map((s) =>
      s.id === 1 ? { ...s, wrongCount: nextWrongCount(s.wrongCount, 'good', 'wrong') } : s,
    );
    const queue = filterWrong(afterGood);
    expect(queue.map((s) => s.id)).toEqual([2]);
    // 再次答对 id=2 → 队列为空（空错句本状态）
    const afterAll = afterGood.map((s) =>
      s.id === 2 ? { ...s, wrongCount: nextWrongCount(s.wrongCount, 'easy', 'wrong') } : s,
    );
    expect(filterWrong(afterAll)).toHaveLength(0);
    // 错句模式下答错：错误次数继续增加
    expect(nextWrongCount(1, 'again', 'wrong')).toBe(2);
  });

  it('队列数量 = filterWrong 数量（按钮数字与队列一致）', () => {
    const list = [
      make({ id: 1, wrongCount: 1 }),
      make({ id: 2, wrongCount: 0 }),
      make({ id: 3, wrongCount: 5 }),
    ];
    expect(filterWrong(list).length).toBe(2);
  });
});
