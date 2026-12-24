import { describe, expect, it } from 'vitest';
import { computeTrainingStats, countByType, resolveTrainingSentences, typeLabel } from '../src/training';
import { normalizeTrainingRecord } from '../src/backup';
import type { Sentence, TrainingRecord } from '../src/types';

function makeSentence(overrides: Partial<Sentence> = {}): Sentence {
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

function makeRec(overrides: Partial<TrainingRecord> = {}): TrainingRecord {
  return {
    id: 1,
    type: 'favorite',
    scopeName: '收藏·随机',
    sentenceIds: [1, 2, 3],
    startedAt: 0,
    completedAt: 0,
    status: 'completed',
    completedCount: 3,
    ...overrides,
  };
}

describe('V1.4 训练记录', () => {
  it('typeLabel', () => {
    expect(typeLabel('favorite')).toBe('收藏');
    expect(typeLabel('scene')).toBe('场景');
    expect(typeLabel('song')).toBe('歌曲');
    expect(typeLabel('mastery')).toBe('掌握程度');
  });

  it('computeTrainingStats：只统计已完成；今日按 completedAt 判断', () => {
    const now = new Date(2026, 11, 23, 12, 0, 0).getTime();
    const yesterday = new Date(2026, 11, 22, 12, 0, 0).getTime();
    const records = [
      makeRec({ id: 1, status: 'completed', completedAt: now, completedCount: 5 }),
      makeRec({ id: 2, status: 'completed', completedAt: now, completedCount: 3 }),
      makeRec({ id: 3, status: 'completed', completedAt: yesterday, completedCount: 10 }),
      makeRec({ id: 4, status: 'in-progress', completedAt: 0, completedCount: 0 }),
    ];
    expect(computeTrainingStats(records, now)).toEqual({ todaySessions: 2, todaySentences: 8, totalSessions: 3 });
  });

  it('countByType：只统计已完成', () => {
    const records = [
      makeRec({ id: 1, type: 'favorite', status: 'completed' }),
      makeRec({ id: 2, type: 'favorite', status: 'completed' }),
      makeRec({ id: 3, type: 'song', status: 'completed' }),
      makeRec({ id: 4, type: 'scene', status: 'in-progress' }),
    ];
    expect(countByType(records)).toEqual({ favorite: 2, scene: 0, song: 1, mastery: 0 });
  });

  it('normalizeTrainingRecord：往返保留；非法类型返回 null', () => {
    const r = normalizeTrainingRecord({
      id: 7,
      type: 'song',
      scopeName: 'Hello',
      sentenceIds: [1, 2],
      startedAt: 1000,
      completedAt: 2000,
      status: 'completed',
      completedCount: 2,
    });
    expect(r).toMatchObject({ id: 7, type: 'song', scopeName: 'Hello', sentenceIds: [1, 2], status: 'completed', completedCount: 2 });
    expect(normalizeTrainingRecord({ type: 'bad', scopeName: 'x' })).toBeNull();
    const round = normalizeTrainingRecord(JSON.parse(JSON.stringify(r)));
    expect(round!.type).toBe('song');
    expect(round!.sentenceIds).toEqual([1, 2]);
  });

  it('resolveTrainingSentences：按 sentenceIds 关联现有句子，缺失句跳过', () => {
    const record = makeRec({ sentenceIds: [1, 2, 3, 4] });
    const sentences = [makeSentence({ id: 1 }), makeSentence({ id: 3 }), makeSentence({ id: 5 })];
    const r = resolveTrainingSentences(record, sentences);
    expect(r.sentences.map((s) => s.id)).toEqual([1, 3]);
    expect(r.missing).toBe(2);
  });
});
