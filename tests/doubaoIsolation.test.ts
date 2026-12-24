import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildDoubaoCopyText, buildDoubaoPrompt, dedupeSentences } from '../src/doubao';
import { emptyDoubaoFilters, filterDoubaoList, resolveSelected, toggleSelection } from '../src/doubaoSelect';
import { computeFormalReviewStats } from '../src/reviewStats';
import { computeTrainingStats } from '../src/training';
import type { Sentence, TrainingRecord } from '../src/types';

function make(overrides: Partial<Sentence> = {}): Sentence {
  return {
    id: 1,
    zh: '你好',
    en: 'Hello',
    category: '日常交流',
    note: '',
    createdAt: 0,
    updatedAt: 0,
    interval: 3,
    ease: 2.5,
    reps: 2,
    lapses: 0,
    wrongCount: 0,
    nextReviewAt: 0,
    reviewTotal: 7,
    lastReviewedAt: 1700000000000,
    reviewDaily: { '2023-11-14': { total: 2, again: 1, hard: 0, good: 1, easy: 0 } },
    links: [],
    ...overrides,
  };
}

describe('V1.5 豆包陪练：数据隔离（不写库、不改复习 / 训练数据）', () => {
  it('豆包相关模块不依赖数据库与任何 store（不会写入数据）', () => {
    for (const f of ['doubao.ts', 'doubaoSelect.ts']) {
      const src = readFileSync(fileURLToPath(new URL(`../src/${f}`, import.meta.url)), 'utf8');
      expect(src).not.toMatch(/from '@\/db'/);
      expect(src).not.toMatch(/from '\.\/db'/);
      expect(src).not.toMatch(/\bdb\.(sentences|trainings|songs|songSentences)\b/);
      expect(src).not.toMatch(/useSentences|useTrainings|useSongs/);
      expect(src).not.toMatch(/localStorage|sessionStorage/);
    }
  });

  it('生成文本 / 提示词 / 筛选选择均不改变句子与正式复习统计', () => {
    const list = [make({ id: 1 }), make({ id: 2, en: 'Bye', zh: '再见', reviewTotal: 0 }), make({ id: 3, en: 'Hi', zh: '嗨', reviewTotal: 0 })];
    const before = JSON.stringify(list);
    const statsBefore = computeFormalReviewStats(list, 7, 1700000000000);

    dedupeSentences(list);
    buildDoubaoCopyText(list);
    buildDoubaoPrompt(list);
    filterDoubaoList(list, { ...emptyDoubaoFilters(), keyword: 'hello' }, new Map(list.map((s) => [s.id!, s] as const)));
    const selected = toggleSelection([], 1);
    resolveSelected(list, selected);

    expect(JSON.stringify(list)).toBe(before);
    expect(computeFormalReviewStats(list, 7, 1700000000000)).toEqual(statsBefore);
  });

  it('不产生任何训练记录：豆包模块没有训练记录写入，训练统计保持不变', () => {
    const records: TrainingRecord[] = [
      {
        id: 1,
        type: 'favorite',
        scopeName: '收藏·随机',
        sentenceIds: [1],
        startedAt: 1000,
        completedAt: 2000,
        status: 'completed',
        completedCount: 1,
      },
    ];
    const before = computeTrainingStats(records, 2000);
    buildDoubaoPrompt([make({ id: 1 })]);
    buildDoubaoCopyText([make({ id: 1 })]);
    expect(computeTrainingStats(records, 2000)).toEqual(before);
    expect(records).toHaveLength(1);
  });
});
