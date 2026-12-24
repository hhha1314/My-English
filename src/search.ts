import type { Sentence } from './types';

/**
 * 句子是否命中搜索关键字：
 * 覆盖 英文原句 / 中文释义 / 备注 / 分类名称 / 使用场景，以及关联句子的中英文。
 */
export function sentenceMatchesKeyword(
  s: Sentence,
  keyword: string,
  byId: ReadonlyMap<number, Sentence>,
): boolean {
  const k = keyword.trim().toLowerCase();
  if (!k) return true;
  const fields = [s.zh, s.en, s.note, s.category, ...(s.scenes ?? [])];
  if (fields.some((x) => (x || '').toLowerCase().includes(k))) return true;
  return (s.links ?? []).some((l) => {
    const t = byId.get(l.targetId);
    return t ? [t.zh, t.en].some((x) => (x || '').toLowerCase().includes(k)) : false;
  });
}
