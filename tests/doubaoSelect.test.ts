import { describe, expect, it } from 'vitest';
import {
  addAllSelection,
  emptyDoubaoFilters,
  filterDoubaoList,
  isAllSelected,
  normalizeSelectedIds,
  removeFromSelection,
  resolveSelected,
  toggleSelection,
} from '../src/doubaoSelect';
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

const LIST: Sentence[] = [
  make({ id: 1, en: 'Hello', zh: '你好', scenes: ['日常交流'], favorite: true, mastery: 'basic', sourceSongId: 1, sourceSongTitle: 'Song A' }),
  make({ id: 2, en: 'Bye', zh: '再见', scenes: ['工作沟通'], mastery: 'unfamiliar' }),
  make({ id: 3, en: 'Hi there', zh: '嗨', scenes: ['日常交流'], sourceSongId: 1, sourceSongTitle: 'Song A' }),
  make({ id: 4, en: 'Yo', zh: '哟' }),
];
const BY_ID = new Map(LIST.map((s) => [s.id!, s] as const));

describe('V1.5 豆包陪练：多条件筛选', () => {
  it('默认无筛选返回全部', () => {
    expect(filterDoubaoList(LIST, emptyDoubaoFilters(), BY_ID).map((s) => s.id)).toEqual([1, 2, 3, 4]);
  });

  it('场景筛选', () => {
    const f = { ...emptyDoubaoFilters(), scene: '日常交流' };
    expect(filterDoubaoList(LIST, f, BY_ID).map((s) => s.id)).toEqual([1, 3]);
  });

  it('歌曲来源筛选', () => {
    const f = { ...emptyDoubaoFilters(), songId: 1 };
    expect(filterDoubaoList(LIST, f, BY_ID).map((s) => s.id)).toEqual([1, 3]);
  });

  it('收藏筛选', () => {
    const f = { ...emptyDoubaoFilters(), favoriteOnly: true };
    expect(filterDoubaoList(LIST, f, BY_ID).map((s) => s.id)).toEqual([1]);
  });

  it('掌握程度筛选（含未设置）', () => {
    const basic = { ...emptyDoubaoFilters(), mastery: 'basic' as const };
    expect(filterDoubaoList(LIST, basic, BY_ID).map((s) => s.id)).toEqual([1]);
    const unset = { ...emptyDoubaoFilters(), mastery: 'unset' as const };
    expect(filterDoubaoList(LIST, unset, BY_ID).map((s) => s.id)).toEqual([3, 4]);
  });

  it('关键词搜索（英文 / 中文 / 场景 / 备注）', () => {
    expect(filterDoubaoList(LIST, { ...emptyDoubaoFilters(), keyword: 'hi' }, BY_ID).map((s) => s.id)).toEqual([3]);
    expect(filterDoubaoList(LIST, { ...emptyDoubaoFilters(), keyword: '再见' }, BY_ID).map((s) => s.id)).toEqual([2]);
    expect(filterDoubaoList(LIST, { ...emptyDoubaoFilters(), keyword: '工作沟通' }, BY_ID).map((s) => s.id)).toEqual([2]);
  });

  it('分类筛选（按分类批量选择）', () => {
    const list = [
      make({ id: 1, en: 'A', zh: '甲', category: '日常交流' }),
      make({ id: 2, en: 'B', zh: '乙', category: '工作沟通' }),
      make({ id: 3, en: 'C', zh: '丙', category: '日常交流' }),
    ];
    const byId = new Map(list.map((s) => [s.id!, s] as const));
    expect(filterDoubaoList(list, { ...emptyDoubaoFilters(), category: '日常交流' }, byId).map((s) => s.id)).toEqual([1, 3]);
    expect(filterDoubaoList(list, { ...emptyDoubaoFilters(), category: '工作沟通' }, byId).map((s) => s.id)).toEqual([2]);
    expect(filterDoubaoList(list, emptyDoubaoFilters(), byId).map((s) => s.id)).toEqual([1, 2, 3]);
  });

  it('多条件组合同时生效', () => {
    const f = { ...emptyDoubaoFilters(), scene: '日常交流', songId: 1, favoriteOnly: true, mastery: 'basic' as const, keyword: 'hello' };
    expect(filterDoubaoList(LIST, f, BY_ID).map((s) => s.id)).toEqual([1]);
    // 任意一个条件不匹配则为空
    expect(filterDoubaoList(LIST, { ...f, favoriteOnly: false, keyword: 'bye' }, BY_ID)).toEqual([]);
  });
});

describe('V1.5 豆包陪练：选择与去重', () => {
  it('点选 / 取消选择', () => {
    expect(toggleSelection([], 1)).toEqual([1]);
    expect(toggleSelection([1], 2)).toEqual([1, 2]);
    expect(toggleSelection([1, 2], 1)).toEqual([2]);
  });

  it('句子 ID 去重（忽略重复与非法 id）', () => {
    expect(normalizeSelectedIds([1, 1, 2, 0, -3, 2])).toEqual([1, 2]);
    expect(toggleSelection([1], 1)).toEqual([]);
    expect(addAllSelection([1], [1, 1, 3])).toEqual([1, 3]);
  });

  it('全选当前筛选结果与取消全选', () => {
    const targets = [1, 3];
    expect(addAllSelection([], targets)).toEqual([1, 3]);
    expect(isAllSelected([1, 3], targets)).toBe(true);
    expect(isAllSelected([1], targets)).toBe(false);
    expect(isAllSelected([], targets)).toBe(false);
    expect(removeFromSelection([1, 2, 3], targets)).toEqual([2]);
  });

  it('筛选变化不会清除已选句子', () => {
    let selected: number[] = [1, 2, 4];
    // 切换筛选条件后，已选 id 保持不变
    selected = [...selected];
    const sceneFiltered = filterDoubaoList(LIST, { ...emptyDoubaoFilters(), scene: '工作沟通' }, BY_ID);
    expect(sceneFiltered.map((s) => s.id)).toEqual([2]);
    expect(resolveSelected(LIST, selected).map((s) => s.id)).toEqual([1, 2, 4]);
  });

  it('resolveSelected 按句库顺序解析、忽略已删除 id、按 id 去重', () => {
    expect(resolveSelected(LIST, [4, 1, 1, 99]).map((s) => s.id)).toEqual([1, 4]);
    expect(resolveSelected(LIST, []).length).toBe(0);
  });
});
