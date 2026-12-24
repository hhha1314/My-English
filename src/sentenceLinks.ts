import type { LinkType, Sentence, SentenceLink } from './types';

export function hasLink(links: SentenceLink[] | undefined, targetId: number, type: LinkType): boolean {
  return !!links?.some((l) => l.targetId === targetId && l.type === type);
}

export function addLinkEntry(links: SentenceLink[] | undefined, link: SentenceLink): SentenceLink[] {
  const base = links ?? [];
  if (base.some((l) => l.targetId === link.targetId && l.type === link.type)) return base;
  return [...base, link];
}

/**
 * 批量追加同一类型的多条关联（多句）。
 * 去重：同 targetId + type 已存在则跳过（不同类型可再对同一句建立关联）；dialog 的 order 自动递增。
 * 返回新数组，不修改输入。
 */
export function addLinkEntries(
  links: SentenceLink[] | undefined,
  targetIds: number[],
  type: LinkType,
): SentenceLink[] {
  const out = [...(links ?? [])];
  const seen = new Set(out.map((l) => `${l.type}:${l.targetId}`));
  let order = type === 'dialog' ? nextDialogOrder(out) : 0;
  for (const targetId of targetIds) {
    if (!Number.isInteger(targetId) || targetId <= 0) continue;
    const key = `${type}:${targetId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ targetId, type, order: type === 'dialog' ? order++ : 0 });
  }
  return out;
}

/**
 * 可关联候选：排除自己与「同类型」已关联的句子（不同类型可以对同一句再建关联），
 * 并支持按英文 / 中文简单关键词过滤。
 */
export function linkCandidates(
  sentences: Sentence[],
  currentId: number | null | undefined,
  links: SentenceLink[] | undefined,
  type: LinkType,
  keyword = '',
): Sentence[] {
  const linked = new Set((links ?? []).filter((l) => l.type === type).map((l) => l.targetId));
  const kw = keyword.trim().toLowerCase();
  return sentences.filter((s) => {
    if (s.id == null) return false;
    if (s.id === currentId || linked.has(s.id)) return false;
    if (!kw) return true;
    return s.en.toLowerCase().includes(kw) || s.zh.toLowerCase().includes(kw);
  });
}

export function removeLinkEntry(links: SentenceLink[] | undefined, targetId: number, type: LinkType): SentenceLink[] {
  return (links ?? []).filter((l) => !(l.targetId === targetId && l.type === type));
}

export function nextDialogOrder(links: SentenceLink[] | undefined): number {
  const orders = (links ?? []).filter((l) => l.type === 'dialog').map((l) => l.order);
  return orders.length === 0 ? 1 : Math.max(...orders) + 1;
}

/** 交换某句子内两个 dialog 关联的顺序，并把 dialog 顺序重新归一化为 1..n。 */
export function reorderDialog(links: SentenceLink[] | undefined, targetId: number, direction: 'up' | 'down'): SentenceLink[] {
  const list = (links ?? []).map((l) => ({ ...l }));
  const dialog = list.filter((l) => l.type === 'dialog').sort((a, b) => a.order - b.order);
  const idx = dialog.findIndex((l) => l.targetId === targetId);
  if (idx < 0) return links ?? [];
  const other = direction === 'up' ? idx - 1 : idx + 1;
  if (other < 0 || other >= dialog.length) return links ?? [];
  const a = dialog[idx];
  const b = dialog[other];
  const tmp = a.order;
  a.order = b.order;
  b.order = tmp;
  dialog.sort((x, y) => x.order - y.order).forEach((d, i) => {
    d.order = i + 1;
  });
  const orderMap = new Map(dialog.map((d) => [d.targetId, d.order]));
  for (const l of list) {
    if (l.type === 'dialog' && orderMap.has(l.targetId)) l.order = orderMap.get(l.targetId)!;
  }
  return list;
}

/** 删除某句子后，清除其它句子中指向该 id 的关联（避免悬空引用）。 */
export function stripLinksToDeleted(sentences: Sentence[], deletedId: number): Sentence[] {
  return sentences.map((s) => {
    if (!s.links || s.links.length === 0) return s;
    const links = s.links.filter((l) => l.targetId !== deletedId);
    return links.length === s.links.length ? s : { ...s, links };
  });
}
