import { describe, expect, it } from 'vitest';
import { decideImportAction, distinctSourceSongs, filterBySong } from '../src/musicImport';
import type { Sentence, SongSentence } from '../src/types';

function makeSentence(overrides: Partial<Sentence> = {}): Sentence {
  return {
    id: 1,
    zh: '',
    en: '',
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

function makeSS(overrides: Partial<SongSentence> = {}): SongSentence {
  return {
    id: 1,
    songId: 1,
    english: 'Hello',
    chinese: '你好',
    notes: '',
    importStatus: 'pending',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe('V1.3 音乐句子导入决策', () => {
  it('未导入且句库无相同英文 → create', () => {
    expect(decideImportAction(makeSS(), [makeSentence({ en: 'Other' })]).action).toBe('create');
  });

  it('已导入 → skip-imported', () => {
    expect(decideImportAction(makeSS({ importStatus: 'imported', importedSentenceId: 5 }), []).action).toBe('skip-imported');
  });

  it('英文为空 → fail-empty', () => {
    expect(decideImportAction(makeSS({ english: '  ' }), []).action).toBe('fail-empty');
  });

  it('句库已有相同英文 → link-existing 并返回已有句子 id（不覆盖原句）', () => {
    const r = decideImportAction(makeSS({ english: 'Hello' }), [makeSentence({ id: 9, en: 'Hello' })]);
    expect(r.action).toBe('link-existing');
    expect(r.existingId).toBe(9);
  });

  it('distinctSourceSongs：按歌曲 id 去重并返回歌名与数量', () => {
    const list = [
      makeSentence({ id: 1, sourceType: 'music', sourceSongId: 3, sourceSongTitle: 'Hello' }),
      makeSentence({ id: 2, sourceType: 'music', sourceSongId: 3, sourceSongTitle: 'Hello' }),
      makeSentence({ id: 3, sourceType: 'music', sourceSongId: 4, sourceSongTitle: 'Rolling' }),
      makeSentence({ id: 4 }),
    ];
    expect(distinctSourceSongs(list)).toEqual([
      { id: 3, title: 'Hello', count: 2 },
      { id: 4, title: 'Rolling', count: 1 },
    ]);
    expect(distinctSourceSongs([makeSentence({ id: 1 })])).toEqual([]);
  });

  it('filterBySong：只返回某歌曲的句子', () => {
    const list = [
      makeSentence({ id: 1, sourceSongId: 3 }),
      makeSentence({ id: 2, sourceSongId: 3 }),
      makeSentence({ id: 3, sourceSongId: 4 }),
      makeSentence({ id: 4 }),
    ];
    expect(filterBySong(list, 3).map((s) => s.id)).toEqual([1, 2]);
    expect(filterBySong(list, 99)).toEqual([]);
  });
});
