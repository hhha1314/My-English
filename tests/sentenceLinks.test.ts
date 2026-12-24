import { describe, expect, it } from 'vitest';
import {
  addLinkEntry,
  hasLink,
  nextDialogOrder,
  removeLinkEntry,
  reorderDialog,
  stripLinksToDeleted,
} from '../src/sentenceLinks';
import type { Sentence, SentenceLink } from '../src/types';

describe('sentenceLinks', () => {
  it('addLinkEntry 不重复添加同一关联', () => {
    const link: SentenceLink = { targetId: 2, type: 'scene', order: 0 };
    const r1 = addLinkEntry(undefined, link);
    const r2 = addLinkEntry(r1, link);
    expect(r2).toHaveLength(1);
    expect(hasLink(r2, 2, 'scene')).toBe(true);
  });

  it('removeLinkEntry 移除指定关联', () => {
    const links: SentenceLink[] = [
      { targetId: 2, type: 'scene', order: 0 },
      { targetId: 3, type: 'dialog', order: 1 },
    ];
    const r = removeLinkEntry(links, 2, 'scene');
    expect(r).toHaveLength(1);
    expect(r[0].targetId).toBe(3);
  });

  it('nextDialogOrder 递增', () => {
    expect(nextDialogOrder(undefined)).toBe(1);
    expect(nextDialogOrder([{ targetId: 2, type: 'dialog', order: 3 }])).toBe(4);
  });

  it('stripLinksToDeleted 清除悬空引用', () => {
    const sentences = [
      { id: 1, links: [{ targetId: 2, type: 'dialog' as const, order: 1 }] },
      { id: 2, links: [{ targetId: 1, type: 'dialog' as const, order: 1 }] },
      { id: 3, links: [{ targetId: 1, type: 'scene' as const, order: 0 }] },
    ] as Sentence[];
    const r = stripLinksToDeleted(sentences, 1);
    expect(r[1].links).toEqual([]);
    expect(r[2].links).toEqual([]);
  });

  it('reorderDialog 交换顺序并归一化', () => {
    const links: SentenceLink[] = [
      { targetId: 2, type: 'dialog', order: 1 },
      { targetId: 3, type: 'dialog', order: 2 },
      { targetId: 4, type: 'dialog', order: 3 },
    ];
    const r = reorderDialog(links, 2, 'down');
    const dialog = r.filter((l) => l.type === 'dialog').sort((a, b) => a.order - b.order);
    expect(dialog[0].targetId).toBe(3);
    expect(dialog[0].order).toBe(1);
    expect(dialog[1].targetId).toBe(2);
    expect(dialog[1].order).toBe(2);
  });

  it('similar / synonym 沿用非 dialog 逻辑：order 为 0，addLinkEntry 去重，removeLinkEntry 删除', () => {
    const similar: SentenceLink = { targetId: 2, type: 'similar', order: 0 };
    const synonym: SentenceLink = { targetId: 3, type: 'synonym', order: 0 };
    expect(addLinkEntry(undefined, similar)).toEqual([similar]);
    expect(addLinkEntry([similar], similar)).toHaveLength(1); // 不重复添加
    const list = addLinkEntry([similar], synonym);
    expect(list).toEqual([similar, synonym]);
    expect(removeLinkEntry(list, 2, 'similar')).toEqual([synonym]);
  });

  it('stripLinksToDeleted 对 similar / synonym 同样清除悬空引用', () => {
    const sentences = [
      { id: 1, links: [{ targetId: 2, type: 'similar' as const, order: 0 }] },
      { id: 2, links: [{ targetId: 1, type: 'synonym' as const, order: 0 }] },
    ] as Sentence[];
    const r = stripLinksToDeleted(sentences, 1);
    expect(r[1].links).toEqual([]);
  });
});
