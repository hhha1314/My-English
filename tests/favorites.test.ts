import { describe, expect, it } from 'vitest';
import {
  buildFavoriteQueue,
  filterFavorite,
  isFavoriteSentence,
  nextFavoriteState,
  practiceUpdate,
} from '../src/sentenceState';
import { normalizeSentence } from '../src/backup';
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

describe('P2-05 重点收藏', () => {
  it('isFavoriteSentence / filterFavorite 只认 favorite===true', () => {
    expect(isFavoriteSentence(make({ favorite: true }))).toBe(true);
    expect(isFavoriteSentence(make({ favorite: false }))).toBe(false);
    expect(isFavoriteSentence(make({}))).toBe(false);
    const list = [make({ id: 1, favorite: true }), make({ id: 2, favorite: false }), make({ id: 3 })];
    expect(filterFavorite(list).map((s) => s.id)).toEqual([1]);
    expect(filterFavorite([])).toEqual([]);
  });

  it('nextFavoriteState 来回切换，不产生重复数据', () => {
    expect(nextFavoriteState(undefined)).toBe(true);
    expect(nextFavoriteState(false)).toBe(true);
    expect(nextFavoriteState(true)).toBe(false);
  });

  it('buildFavoriteQueue 只取收藏句；随机 ≤10；分类按分类过滤', () => {
    const list = [
      make({ id: 1, favorite: true, category: '工作沟通' }),
      make({ id: 2, favorite: true, category: '日常交流' }),
      make({ id: 3, favorite: false, category: '工作沟通' }),
      make({ id: 4, favorite: true, category: '工作沟通' }),
    ];
    const random = buildFavoriteQueue(list, 'random', '');
    expect(random.length).toBeLessThanOrEqual(10);
    expect(random.every((s) => s.favorite === true)).toBe(true);
    const byCat = buildFavoriteQueue(list, 'category', '工作沟通');
    expect(byCat.map((s) => s.id).sort()).toEqual([1, 4]);
    expect(buildFavoriteQueue(list, 'category', '不存在')).toEqual([]);
  });

  it('buildFavoriteQueue 为只读：不改动输入句子的 SM-2/reviewTotal/favorite', () => {
    const s = make({
      id: 1,
      favorite: true,
      reps: 2,
      lapses: 1,
      interval: 3,
      nextReviewAt: 999,
      reviewTotal: 5,
    });
    const before = JSON.parse(JSON.stringify([s]));
    buildFavoriteQueue([s], 'random', '');
    expect(s).toEqual(before[0]);
  });

  it('practiceUpdate 不写 favorite / SM-2 / reviewTotal（收藏专项复习不改变这些）', () => {
    const p = practiceUpdate(1, 'again', 'quick');
    expect('favorite' in p).toBe(false);
    expect('reps' in p).toBe(false);
    expect('interval' in p).toBe(false);
    expect('ease' in p).toBe(false);
    expect('lapses' in p).toBe(false);
    expect('nextReviewAt' in p).toBe(false);
    expect('reviewTotal' in p).toBe(false);
  });

  it('备份恢复保留 favorite，且不丢 id / links / reviewTotal；旧备份缺失时视为未收藏', () => {
    const withFav = normalizeSentence({
      zh: '你好',
      en: 'Hello',
      favorite: true,
      id: 7,
      reviewTotal: 3,
      links: [],
    });
    expect(withFav!.favorite).toBe(true);
    expect(withFav!.id).toBe(7);
    expect(withFav!.reviewTotal).toBe(3);
    expect(withFav!.links).toEqual([]);

    const withoutFav = normalizeSentence({ zh: '你好', en: 'Hello' });
    expect(withoutFav!.favorite).toBeUndefined();
    expect(isFavoriteSentence(withoutFav!)).toBe(false);

    const round = normalizeSentence(JSON.parse(JSON.stringify(withFav)));
    expect(round!.favorite).toBe(true);
  });
});
