import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  collectExpressionGroups,
  collectDialogGroups,
  collectSceneGroups,
  groupByCategory,
  groupByScene,
  groupByTopic,
  searchByKeyword,
} from '../src/expressionHub';
import type { Sentence } from '../src/types';

function make(overrides: Partial<Sentence> = {}): Sentence {
  return {
    id: 1,
    zh: '甲',
    en: 'A',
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

describe('V1.7 常用表达归纳：场景 / 分类 / 专题分组', () => {
  it('按场景分组：一句可出现在多个场景组，保留场景名', () => {
    const list = [
      make({ id: 1, scenes: ['餐厅', '旅行'] }),
      make({ id: 2, scenes: ['餐厅'] }),
      make({ id: 3, scenes: [] }),
    ];
    const groups = groupByScene(list);
    expect(groups.map((g) => g.label)).toEqual(['餐厅', '旅行']); // localeCompare 排序
    const rest = groups.find((g) => g.label === '餐厅')!;
    expect(rest.sentences.map((s) => s.id)).toEqual([1, 2]);
    const travel = groups.find((g) => g.label === '旅行')!;
    expect(travel.sentences.map((s) => s.id)).toEqual([1]);
  });

  it('按分类分组：空分类归入未分类', () => {
    const list = [make({ id: 1, category: '工作' }), make({ id: 2, category: '' }), make({ id: 3, category: '工作' })];
    const groups = groupByCategory(list);
    expect(groups.map((g) => g.label)).toEqual(['工作', '未分类']);
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 3]);
    expect(groups[1].sentences.map((s) => s.id)).toEqual([2]);
  });

  it('按专题分组：只含有效句子，空专题不显示，保留 topicId', () => {
    const list = [make({ id: 1 }), make({ id: 2 }), make({ id: 3 })];
    const topics = [
      { id: 1, name: 'T1', sentenceIds: [1, 99, 2] },
      { id: 2, name: 'T2', sentenceIds: [] },
    ];
    const groups = groupByTopic(list, topics);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('T1');
    expect(groups[0].topicId).toBe(1);
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2]); // 99 忽略
  });

  it('空句库：三个分组维度均返回空', () => {
    expect(groupByScene([])).toEqual([]);
    expect(groupByCategory([])).toEqual([]);
    expect(groupByTopic([], [])).toEqual([]);
    expect(collectExpressionGroups([])).toEqual([]);
  });
});

describe('V1.7 常用表达归纳：表达关联聚合', () => {
  it('按 expression / similar / synonym 分别聚合并区分标签', () => {
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'expression', order: 0 }] }),
      make({
        id: 2,
        links: [
          { targetId: 1, type: 'expression', order: 0 },
          { targetId: 3, type: 'similar', order: 0 },
        ],
      }),
      make({
        id: 3,
        links: [
          { targetId: 2, type: 'similar', order: 0 },
          { targetId: 4, type: 'synonym', order: 0 },
        ],
      }),
      make({ id: 4, links: [{ targetId: 3, type: 'synonym', order: 0 }] }),
      make({ id: 5 }), // 无关联
    ];
    const groups = collectExpressionGroups(list);
    // 三类各一组
    expect(groups.map((g) => g.kind)).toEqual(['expression', 'similar', 'synonym']);
    expect(groups.map((g) => g.label)).toEqual(['同类表达', '相似表达', '同义表达']);
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2]);
    expect(groups[1].sentences.map((s) => s.id)).toEqual([2, 3]);
    expect(groups[2].sentences.map((s) => s.id)).toEqual([3, 4]);
  });

  it('避免错误的传递性合并：跨类型不合并', () => {
    // A ~expression~ B，B ~similar~ C：不应把 A、C 归到同一组
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'expression', order: 0 }] }),
      make({
        id: 2,
        links: [
          { targetId: 1, type: 'expression', order: 0 },
          { targetId: 3, type: 'similar', order: 0 },
        ],
      }),
      make({ id: 3, links: [{ targetId: 2, type: 'similar', order: 0 }] }),
    ];
    const groups = collectExpressionGroups(list);
    expect(groups.map((g) => g.kind)).toEqual(['expression', 'similar']);
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2]);
    expect(groups[1].sentences.map((s) => s.id)).toEqual([2, 3]);
  });

  it('关联组去重：同一句在组内只出现一次', () => {
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'similar', order: 0 }] }),
      make({ id: 2, links: [{ targetId: 1, type: 'similar', order: 0 }] }),
    ];
    const groups = collectExpressionGroups(list);
    expect(groups).toHaveLength(1);
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2]);
    expect(new Set(groups[0].sentences.map((s) => s.id)).size).toBe(2);
  });

  it('无关联句子不强行归组', () => {
    const list = [make({ id: 1 }), make({ id: 2 })];
    expect(collectExpressionGroups(list)).toEqual([]);
  });

  it('删除句子后（悬空 targetId）自动忽略', () => {
    const list = [
      make({ id: 1, links: [{ targetId: 999, type: 'similar', order: 0 }] }),
      make({ id: 2, links: [{ targetId: 1, type: 'similar', order: 0 }] }),
    ];
    const groups = collectExpressionGroups(list);
    // 1→999 悬空被忽略；2→1 有效 → 相似组 {1,2}
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('similar');
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2]);
  });

  it('仅悬空关联（targetId 已删除）不归组', () => {
    const list = [make({ id: 1, links: [{ targetId: 999, type: 'similar', order: 0 }] })];
    expect(collectExpressionGroups(list)).toEqual([]);
  });
});

describe('V1.7 常用表达归纳：关键词搜索', () => {
  const list = [
    make({ id: 1, en: 'Hello', zh: '你好', scenes: ['问候'] }),
    make({ id: 2, en: 'Bye', zh: '再见', note: '道别用语' }),
    make({ id: 3, en: 'Nice', zh: '不错', category: '工作' }),
  ];
  const byId = new Map(list.map((s) => [s.id!, s] as const));

  it('搜索英文 / 中文 / 场景 / 备注', () => {
    expect(searchByKeyword(list, 'hello', byId).map((s) => s.id)).toEqual([1]);
    expect(searchByKeyword(list, '再见', byId).map((s) => s.id)).toEqual([2]);
    expect(searchByKeyword(list, '问候', byId).map((s) => s.id)).toEqual([1]);
    expect(searchByKeyword(list, '道别', byId).map((s) => s.id)).toEqual([2]);
  });

  it('空关键词返回空数组', () => {
    expect(searchByKeyword(list, '', byId)).toEqual([]);
    expect(searchByKeyword(list, '   ', byId)).toEqual([]);
  });
});

describe('V1.7 常用表达归纳：纯函数与数据隔离', () => {
  it('不修改输入数据', () => {
    const list = [
      make({ id: 1, scenes: ['餐厅'], links: [{ targetId: 2, type: 'similar', order: 0 }] }),
      make({ id: 2, scenes: ['餐厅'], links: [{ targetId: 1, type: 'similar', order: 0 }] }),
    ];
    const before = JSON.stringify(list);
    groupByScene(list);
    groupByCategory(list);
    collectExpressionGroups(list);
    expect(JSON.stringify(list)).toBe(before);
  });

  it('expressionHub 不依赖数据库 / store，不写 SM-2 相关字段', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/expressionHub.ts', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/from ['"]@\/db['"]/);
    expect(src).not.toMatch(/from ['"]\.\/db['"]/);
    expect(src).not.toMatch(/useSentences|useTrainings|useSongs/);
    for (const f of ['reviewTotal', 'nextReviewAt', 'wrongCount', 'reps', 'ease', 'lapses', 'reviewDaily', 'lastReviewedAt', 'interval', 'setMastery', 'store.review', 'store.practice']) {
      expect(src).not.toContain(f);
    }
  });
});

describe('V1.7 场景关联 / 对话上下文聚合', () => {
  it('scene 双向关联聚合为一组', () => {
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'scene', order: 0 }] }),
      make({ id: 2, links: [{ targetId: 1, type: 'scene', order: 0 }] }),
    ];
    const groups = collectSceneGroups(list);
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('scene-link');
    expect(groups[0].label).toBe('场景关联');
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2]);
  });

  it('scene 连通分组及去重', () => {
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'scene', order: 0 }] }),
      make({ id: 2, links: [{ targetId: 1, type: 'scene', order: 0 }, { targetId: 3, type: 'scene', order: 0 }] }),
      make({ id: 3, links: [{ targetId: 2, type: 'scene', order: 0 }] }),
    ];
    const groups = collectSceneGroups(list);
    expect(groups).toHaveLength(1);
    expect(groups[0].sentences.map((s) => s.id)).toEqual([1, 2, 3]);
    expect(new Set(groups[0].sentences.map((s) => s.id)).size).toBe(3);
  });

  it('scene 无关联不归组', () => {
    const list = [make({ id: 1 }), make({ id: 2 })];
    expect(collectSceneGroups(list)).toEqual([]);
  });

  it('dialog 独立于 scene 聚合，不混组', () => {
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'scene', order: 0 }] }),
      make({ id: 2, links: [{ targetId: 1, type: 'scene', order: 0 }, { targetId: 3, type: 'dialog', order: 1 }] }),
      make({ id: 3, links: [{ targetId: 2, type: 'dialog', order: 1 }] }),
    ];
    const scene = collectSceneGroups(list);
    const dialog = collectDialogGroups(list);
    expect(scene).toHaveLength(1);
    expect(scene[0].sentences.map((s) => s.id)).toEqual([1, 2]);
    expect(dialog).toHaveLength(1);
    expect(dialog[0].kind).toBe('dialog');
    expect(dialog[0].label).toBe('对话上下文');
    expect(dialog[0].sentences.map((s) => s.id)).toEqual([2, 3]);
  });

  it('dialog 按现有 order 升序展示', () => {
    const list = [
      make({ id: 10, links: [{ targetId: 11, type: 'dialog', order: 3 }, { targetId: 12, type: 'dialog', order: 2 }] }),
      make({ id: 11, links: [{ targetId: 10, type: 'dialog', order: 1 }] }),
      make({ id: 12, links: [{ targetId: 10, type: 'dialog', order: 2 }] }),
    ];
    const groups = collectDialogGroups(list);
    expect(groups).toHaveLength(1);
    // order：11=1，10=min(3,2)=2，12=2 → 11,10,12（10 与 12 同 order，按 id 兜底）
    expect(groups[0].sentences.map((s) => s.id)).toEqual([11, 10, 12]);
  });

  it('悬空 targetId 忽略（scene/dialog）', () => {
    const sceneList = [make({ id: 1, links: [{ targetId: 999, type: 'scene', order: 0 }] })];
    expect(collectSceneGroups(sceneList)).toEqual([]);
    const dialogList = [make({ id: 1, links: [{ targetId: 999, type: 'dialog', order: 1 }] })];
    expect(collectDialogGroups(dialogList)).toEqual([]);
  });

  it('空数据返回空数组，且不修改输入数据', () => {
    expect(collectSceneGroups([])).toEqual([]);
    expect(collectDialogGroups([])).toEqual([]);
    const list = [
      make({ id: 1, links: [{ targetId: 2, type: 'scene', order: 0 }, { targetId: 3, type: 'dialog', order: 1 }] }),
      make({ id: 2, links: [{ targetId: 1, type: 'scene', order: 0 }] }),
      make({ id: 3, links: [{ targetId: 1, type: 'dialog', order: 1 }] }),
    ];
    const before = JSON.stringify(list);
    collectSceneGroups(list);
    collectDialogGroups(list);
    expect(JSON.stringify(list)).toBe(before);
  });
});
