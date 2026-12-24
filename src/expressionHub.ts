import type { LinkType, Sentence } from './types';
import type { Topic } from './topic';
import { filterByTopic } from './topic';
import { sentenceMatchesKeyword } from './search';

/** 常用表达归纳：所有结果都由现有数据通过纯函数实时计算，不复制、不持久化。 */

export interface ExpressionGroup {
  /** 分组唯一键（用于折叠展开） */
  key: string;
  /** 分组显示名 */
  label: string;
  /** 句子数量 */
  count: number;
  /** 组内句子（按 id 升序，去重） */
  sentences: Sentence[];
  /** 专题分组时用于跳转 */
  topicId?: number;
  /** 维度标识 */
  kind: 'scene' | 'category' | 'topic' | 'expression' | 'similar' | 'synonym' | 'scene-link' | 'dialog';
}

function sortById(list: Sentence[]): Sentence[] {
  return [...list].sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
}

function dedupeById(list: Sentence[]): Sentence[] {
  const seen = new Set<number>();
  const out: Sentence[] = [];
  for (const s of list) {
    if (s.id == null || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push(s);
  }
  return out;
}

/** 按使用场景分组：同一句可出现在多个场景组。 */
export function groupByScene(sentences: Sentence[]): ExpressionGroup[] {
  const map = new Map<string, Sentence[]>();
  for (const s of sentences) {
    for (const sc of new Set(s.scenes ?? [])) {
      const list = map.get(sc) ?? [];
      list.push(s);
      map.set(sc, list);
    }
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, list]) => ({
      key: `scene:${label}`,
      label,
      count: list.length,
      sentences: sortById(dedupeById(list)),
      kind: 'scene',
    }));
}

/** 按分类分组。 */
export function groupByCategory(sentences: Sentence[]): ExpressionGroup[] {
  const map = new Map<string, Sentence[]>();
  for (const s of sentences) {
    const c = s.category || '未分类';
    const list = map.get(c) ?? [];
    list.push(s);
    map.set(c, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, list]) => ({
      key: `category:${label}`,
      label,
      count: list.length,
      sentences: sortById(dedupeById(list)),
      kind: 'category',
    }));
}

/** 按专题分组：只显示包含有效句子的专题。 */
export function groupByTopic(sentences: Sentence[], topics: Topic[]): ExpressionGroup[] {
  return topics
    .map((t) => {
      const list = dedupeById(filterByTopic(sentences, t));
      return { t, list };
    })
    .filter((x) => x.list.length > 0)
    .sort((a, b) => a.t.name.localeCompare(b.t.name))
    .map(({ t, list }) => ({
      key: `topic:${t.id}`,
      label: t.name,
      count: list.length,
      sentences: sortById(list),
      topicId: t.id,
      kind: 'topic' as const,
    }));
}

const REL_KINDS: { kind: 'expression' | 'similar' | 'synonym'; label: string }[] = [
  { kind: 'expression', label: '同类表达' },
  { kind: 'similar', label: '相似表达' },
  { kind: 'synonym', label: '同义表达' },
];

/** 对某种关联类型做无向连通分量聚合（只算真实存在的双向边，悬空 target 忽略）。 */
function componentsForKind(sentences: Sentence[], kind: LinkType): Sentence[][] {
  const byId = new Map<number, Sentence>();
  for (const s of sentences) if (s.id != null) byId.set(s.id, s);

  const adj = new Map<number, number[]>();
  const nodes = new Set<number>();
  const addEdge = (a: number, b: number) => {
    const al = adj.get(a) ?? [];
    al.push(b);
    adj.set(a, al);
  };
  for (const s of sentences) {
    if (s.id == null) continue;
    for (const l of s.links ?? []) {
      if (l.type !== kind) continue;
      if (!byId.has(l.targetId)) continue;
      nodes.add(s.id);
      nodes.add(l.targetId);
      addEdge(s.id, l.targetId);
      addEdge(l.targetId, s.id);
    }
  }

  const visited = new Set<number>();
  const comps: Sentence[][] = [];
  for (const n of nodes) {
    if (visited.has(n)) continue;
    const comp: number[] = [];
    const stack = [n];
    visited.add(n);
    while (stack.length) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (const nb of adj.get(cur) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          stack.push(nb);
        }
      }
    }
    comp.sort((a, b) => a - b);
    comps.push(comp.map((id) => byId.get(id)!));
  }
  return comps;
}

/**
 * 按表达关联聚合：expression / similar / synonym 三种关联**分别**聚合。
 * 刻意不做跨类型的传递性合并，避免把“相似”间接误当成“同类/同义”而错误聚成一团；
 * 无关联的句子不归组。同一种关联内同一句只出现一次。
 */
export function collectExpressionGroups(sentences: Sentence[]): ExpressionGroup[] {
  const groups: ExpressionGroup[] = [];
  for (const { kind, label } of REL_KINDS) {
    const comps = componentsForKind(sentences, kind);
    comps
      .filter((c) => c.length >= 2)
      .forEach((c, i) => {
        const list = sortById(dedupeById(c));
        groups.push({ key: `${kind}:${i}`, label, count: list.length, sentences: list, kind });
      });
  }
  return groups;
}

/** 关键词搜索：复用 sentenceMatchesKeyword（英文/中文/备注/分类/场景/关联句）。 */
export function searchByKeyword(
  sentences: Sentence[],
  keyword: string,
  byId: ReadonlyMap<number, Sentence>,
): Sentence[] {
  const kw = keyword.trim();
  if (!kw) return [];
  return sentences.filter((s) => sentenceMatchesKeyword(s, kw, byId));
}

/**
 * 按场景关联（links.type='scene'）聚合：无向连通分组、组内去重、忽略悬空 targetId。
 * 只展示真实建立 scene 关联的句子，无关联不归组。
 */
export function collectSceneGroups(sentences: Sentence[]): ExpressionGroup[] {
  return componentsForKind(sentences, 'scene')
    .filter((c) => c.length >= 2)
    .map((c, i) => {
      const list = sortById(dedupeById(c));
      return { key: `scene-link:${i}`, label: '场景关联', count: list.length, sentences: list, kind: 'scene-link' as const };
    });
}

/** 某句在对话关联中的最小 order（用于展示顺序，只读不写）。 */
function dialogOrder(s: Sentence): number {
  let m = Infinity;
  for (const l of s.links ?? []) if (l.type === 'dialog') m = Math.min(m, l.order);
  return Number.isFinite(m) ? m : 0;
}

/**
 * 按对话上下文（links.type='dialog'）聚合：独立于 scene，无向连通分组，
 * 组内按现有 order 升序展示（不修改、不重写 order），同 order 按 id 兜底。
 */
export function collectDialogGroups(sentences: Sentence[]): ExpressionGroup[] {
  return componentsForKind(sentences, 'dialog')
    .filter((c) => c.length >= 2)
    .map((c, i) => {
      const list = dedupeById(c).sort((a, b) => dialogOrder(a) - dialogOrder(b) || (a.id ?? 0) - (b.id ?? 0));
      return { key: `dialog:${i}`, label: '对话上下文', count: list.length, sentences: list, kind: 'dialog' as const };
    });
}
