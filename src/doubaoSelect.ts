import type { MasteryLevel, Sentence } from './types';
import { filterByScene } from './scenes';
import { filterBySong } from './musicImport';
import { filterByMastery, filterUnsetMastery } from './sentenceState';
import { sentenceMatchesKeyword } from './search';

/** 豆包陪练页的筛选条件（全部为临时页面状态，不写入数据库）。 */
export interface DoubaoFilterState {
  keyword: string;
  /** '' = 全部分类 */
  category: string;
  /** '' = 全部场景 */
  scene: string;
  /** null = 全部歌曲 */
  songId: number | null;
  favoriteOnly: boolean;
  /** '' = 全部；'unset' = 未设置掌握程度 */
  mastery: '' | 'unset' | MasteryLevel;
}

export function emptyDoubaoFilters(): DoubaoFilterState {
  return { keyword: '', category: '', scene: '', songId: null, favoriteOnly: false, mastery: '' };
}

/**
 * 按筛选条件过滤句库（复用现有搜索 / 场景 / 歌曲 / 掌握程度实现）。
 * 纯函数，不修改入参数组与句子。
 */
export function filterDoubaoList(
  sentences: Sentence[],
  filters: DoubaoFilterState,
  byId: ReadonlyMap<number, Sentence>,
): Sentence[] {
  let list = sentences;
  if (filters.category) list = list.filter((s) => s.category === filters.category);
  if (filters.scene) list = filterByScene(list, filters.scene);
  if (filters.songId != null) list = filterBySong(list, filters.songId);
  if (filters.favoriteOnly) list = list.filter((s) => s.favorite === true);
  if (filters.mastery === 'unset') list = filterUnsetMastery(list);
  else if (filters.mastery !== '') list = filterByMastery(list, filters.mastery);
  const kw = filters.keyword.trim();
  if (kw) list = list.filter((s) => sentenceMatchesKeyword(s, kw, byId));
  return list;
}

/** 已选 id 去重：保持顺序、丢弃非法值（使用句子 ID 去重）。 */
export function normalizeSelectedIds(ids: number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of ids) {
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** 点选/取消某一句（返回新数组，不修改入参）。 */
export function toggleSelection(ids: number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : normalizeSelectedIds([...ids, id]);
}

/** 全选当前筛选结果（与已选并集，自动去重）。 */
export function addAllSelection(ids: number[], targets: number[]): number[] {
  return normalizeSelectedIds([...ids, ...targets]);
}

/** 取消选中给定的 id（用于「取消全选当前」）。 */
export function removeFromSelection(ids: number[], targets: number[]): number[] {
  const set = new Set(targets);
  return ids.filter((x) => !set.has(x));
}

/** 当前筛选结果是否已全部选中。 */
export function isAllSelected(ids: number[], targets: number[]): boolean {
  return targets.length > 0 && targets.every((t) => ids.includes(t));
}

/**
 * 解析已选句子：按句库顺序返回，自动忽略已不存在的 id，并按 id 去重。
 * 结果与当前筛选无关（筛选变化不会清除已选句子）。
 */
export function resolveSelected(sentences: Sentence[], ids: number[]): Sentence[] {
  const set = new Set(normalizeSelectedIds(ids));
  const out: Sentence[] = [];
  for (const s of sentences) {
    if (s.id != null && set.has(s.id)) out.push(s);
  }
  return out;
}
