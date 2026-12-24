import type { LinkType, Sentence, SentenceLink } from './types';

export function hasLink(links: SentenceLink[] | undefined, targetId: number, type: LinkType): boolean {
  return !!links?.some((l) => l.targetId === targetId && l.type === type);
}

export function addLinkEntry(links: SentenceLink[] | undefined, link: SentenceLink): SentenceLink[] {
  const base = links ?? [];
  if (base.some((l) => l.targetId === link.targetId && l.type === link.type)) return base;
  return [...base, link];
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
