import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { addLinkEntries, addLinkEntry, linkCandidates, removeLinkEntry } from '../src/sentenceLinks';
import { normalizeSentence } from '../src/backup';
import type { Sentence, SentenceLink } from '../src/types';

function make(id: number, overrides: Partial<Sentence> = {}): Sentence {
  return {
    id,
    zh: '中文' + id,
    en: 'English ' + id,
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
    ...overrides,
  };
}

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

describe('V1.7 优化二：相似 / 同义表达多句关联（纯函数）', () => {
  it('一个句子可一次关联 5 个以上表达（批量 addLinkEntries）', () => {
    const links = addLinkEntries(undefined, [2, 3, 4, 5, 6, 7], 'similar');
    expect(links).toHaveLength(6);
    expect(links.every((l) => l.type === 'similar' && l.order === 0)).toBe(true);
    expect(links.map((l) => l.targetId)).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('批量添加去重：已存在的同一（targetId+type）不重复添加，新增的照常追加', () => {
    const existing: SentenceLink[] = [{ targetId: 2, type: 'similar', order: 0 }];
    const r = addLinkEntries(existing, [2, 3, 4], 'similar');
    expect(r.map((l) => l.targetId)).toEqual([2, 3, 4]);
    // 不修改原数组
    expect(existing).toHaveLength(1);
  });

  it('同一句可同时建立「相似表达」与「同义表达」（类型分别存储，互不覆盖）', () => {
    let links: SentenceLink[] = addLinkEntries(undefined, [2, 3], 'similar');
    links = addLinkEntries(links, [2, 4], 'synonym');
    expect(links).toHaveLength(4);
    expect(links.filter((l) => l.targetId === 2).map((l) => l.type).sort()).toEqual(['similar', 'synonym']);
    expect(links.filter((l) => l.type === 'synonym').map((l) => l.targetId)).toEqual([2, 4]);
  });

  it('持续添加：可反复 addLinkEntries 往已有关系里追加新句子', () => {
    let links: SentenceLink[] = addLinkEntries(undefined, [2, 3], 'similar');
    links = addLinkEntries(links, [4], 'similar');
    links = addLinkEntries(links, [5, 6], 'similar');
    expect(links.map((l) => l.targetId)).toEqual([2, 3, 4, 5, 6]);
  });

  it('仅对自己类型去重，其它类型不受影响；并能单独解除其中一条', () => {
    const links: SentenceLink[] = [
      { targetId: 2, type: 'similar', order: 0 },
      { targetId: 2, type: 'synonym', order: 0 },
      { targetId: 3, type: 'similar', order: 0 },
    ];
    const r = removeLinkEntry(links, 2, 'similar');
    expect(r.map((l) => `${l.type}:${l.targetId}`)).toEqual(['synonym:2', 'similar:3']);
    // 解除另一条不受影响
    const r2 = removeLinkEntry(r, 2, 'synonym');
    expect(r2.map((l) => `${l.type}:${l.targetId}`)).toEqual(['similar:3']);
  });

  it('双向关联：源句与每个目标句两端都能互相看到（与 store.addLinks 同样的写法）', () => {
    const targets = [2, 3, 4, 5, 6, 7];
    const sourceLinks = addLinkEntries(undefined, targets, 'synonym');
    const targetLinks = targets.map((tid) => addLinkEntries(undefined, [1], 'synonym'));
    expect(sourceLinks).toHaveLength(6);
    targetLinks.forEach((tl) => {
      expect(tl).toEqual([{ targetId: 1, type: 'synonym', order: 0 }]);
    });
  });

  it('dialog 批量添加时 order 自动递增（不影响其他类型 order=0）', () => {
    const existing: SentenceLink[] = [{ targetId: 2, type: 'dialog', order: 2 }];
    const r = addLinkEntries(existing, [5, 6], 'dialog');
    expect(r.filter((l) => l.type === 'dialog').map((l) => l.order)).toEqual([2, 3, 4]);
    const similar = addLinkEntries(existing, [5, 6], 'similar');
    expect(similar.filter((l) => l.type === 'similar').every((l) => l.order === 0)).toBe(true);
  });

  it('addLinkEntry 仍保持旧语义（单条、不重复）', () => {
    const a = addLinkEntry(undefined, { targetId: 2, type: 'synonym', order: 0 });
    const b = addLinkEntry(a, { targetId: 2, type: 'synonym', order: 0 });
    expect(b).toBe(a);
  });
});

describe('V1.7 优化二：关联候选筛选（按类型去重）', () => {
  const sentences = [
    make(1, { en: 'I am happy', zh: '我很开心' }),
    make(2, { en: 'I am glad', zh: '我很高兴' }),
    make(3, { en: 'I am delighted', zh: '我很欣喜' }),
    make(4, { en: 'See you later', zh: '回头见' }),
  ];
  const links: SentenceLink[] = [
    { targetId: 2, type: 'similar', order: 0 },
    { targetId: 3, type: 'synonym', order: 0 },
  ];

  it('排除自己 + 排除同类型已关联；不同类型已关联的句子仍可出现', () => {
    const c = linkCandidates(sentences, 1, links, 'similar');
    // 2 已是 similar（排除）；3 是 synonym，仍可作为 similar 候选
    expect(c.map((s) => s.id)).toEqual([3, 4]);
    const c2 = linkCandidates(sentences, 1, links, 'synonym');
    expect(c2.map((s) => s.id)).toEqual([2, 4]);
  });

  it('支持按英文 / 中文关键词过滤', () => {
    expect(linkCandidates(sentences, 1, links, 'scene', 'glad').map((s) => s.id)).toEqual([2]);
    expect(linkCandidates(sentences, 1, links, 'scene', '欣喜').map((s) => s.id)).toEqual([3]);
  });

  it('全部类型都不限制候选数量（无 5 条上限）', () => {
    const many = [make(1), ...Array.from({ length: 8 }, (_, i) => make(i + 2))];
    expect(linkCandidates(many, 1, undefined, 'similar')).toHaveLength(8);
    expect(addLinkEntries(undefined, [2, 3, 4, 5, 6, 7, 8, 9], 'similar')).toHaveLength(8);
  });
});

describe('V1.7 优化二：数据兼容与交互接线', () => {
  it('旧 / 新备份 normalizeSentence 均保留多句链接（不丢、不重）', () => {
    const links: SentenceLink[] = [
      { targetId: 2, type: 'similar', order: 0 },
      { targetId: 3, type: 'similar', order: 0 },
      { targetId: 4, type: 'synonym', order: 0 },
      { targetId: 2, type: 'synonym', order: 0 },
    ];
    const s = normalizeSentence({ id: 1, en: 'A', zh: '甲', links });
    expect(s).not.toBeNull();
    expect(s!.links).toEqual(links);
    // 旧备份（无 links）→ 保留向后兼容（normalize 后 links 为空或 undefined，不报错）
    const old = normalizeSentence({ id: 2, en: 'B', zh: '乙' });
    expect(old).not.toBeNull();
    expect(old!.links).toBeUndefined();
  });

  it('SentenceDetail 使用批量添加 / 勾选交互，并分组展示相似 / 同义', () => {
    const src = read('../src/components/SentenceDetail.vue');
    expect(src).toContain('store.addLinks(');
    expect(src).toContain('addSelected');
    expect(src).toContain('确认添加');
    expect(src).toContain('linkCandidates');
    expect(src).toContain('otherLinkGroups');
    expect(src).toContain("similar");
    expect(src).toContain("synonym");
  });

  it('store 暴露批量 addLinks，且仍走 db.sentences.update（同一 links 字段，不新增数据结构）', () => {
    const src = read('../src/store/useSentences.ts');
    expect(src).toContain('async function addLinks(');
    expect(src).toMatch(/\baddLinks,/);
    expect(src).toMatch(/db\.sentences\.update\(/);
    // 不触碰 SM-2 / 统计 / 其它数据字段
    expect(src).not.toMatch(/addLinks[\s\S]{0,600}reviewDaily/);
  });
});
