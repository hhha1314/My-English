import { describe, expect, it } from 'vitest';
import {
  addScenes,
  buildSceneQueue,
  filterByScene,
  filterUnassigned,
  mergeScenes,
  normalizeScenes,
  PRESET_SCENES,
  removeSceneFromList,
  removeScenes,
  renameSceneInList,
  toggleScene,
  usedScenes,
} from '../src/scenes';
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

describe('P2-06 使用场景（多选）', () => {
  it('PRESET_SCENES 提供 10 个预设场景', () => {
    expect(PRESET_SCENES).toHaveLength(10);
  });

  it('normalizeScenes：去空、去重、只保留字符串', () => {
    expect(normalizeScenes(['日常交流', '工作沟通', '日常交流', '', '  ', 42])).toEqual([
      '日常交流',
      '工作沟通',
    ]);
    expect(normalizeScenes(null)).toEqual([]);
    expect(normalizeScenes('不是数组')).toEqual([]);
  });

  it('toggleScene：加入 / 移除', () => {
    expect(toggleScene([], '日常交流')).toEqual(['日常交流']);
    expect(toggleScene(['日常交流', '工作沟通'], '日常交流')).toEqual(['工作沟通']);
  });

  it('filterByScene：只返回包含该场景的句子', () => {
    const list = [
      make({ id: 1, scenes: ['工作沟通'] }),
      make({ id: 2, scenes: ['日常交流', '工作沟通'] }),
      make({ id: 3, scenes: ['旅行出行'] }),
      make({ id: 4 }),
    ];
    expect(filterByScene(list, '工作沟通').map((s) => s.id)).toEqual([1, 2]);
    expect(filterByScene(list, '其他')).toEqual([]);
  });

  it('usedScenes：按预设顺序返回已使用场景', () => {
    expect(usedScenes([make({ scenes: ['旅行出行', '工作沟通'] })])).toEqual(['工作沟通', '旅行出行']);
    expect(usedScenes([make({})])).toEqual([]);
  });

  it('备份恢复保留 scenes，且不丢 id / reviewTotal / favorite / links；旧备份缺失时视为未设置', () => {
    const s = normalizeSentence({
      zh: '你好',
      en: 'Hello',
      scenes: ['工作沟通', '社交聊天'],
      id: 5,
      reviewTotal: 2,
      favorite: true,
      links: [],
    });
    expect(s!.scenes).toEqual(['工作沟通', '社交聊天']);
    expect(s!.id).toBe(5);
    expect(s!.reviewTotal).toBe(2);
    expect(s!.favorite).toBe(true);
    expect(s!.links).toEqual([]);

    const legacy = normalizeSentence({ zh: '你好', en: 'Hello' });
    expect(legacy!.scenes).toBeUndefined();

    const round = normalizeSentence(JSON.parse(JSON.stringify(s)));
    expect(round!.scenes).toEqual(['工作沟通', '社交聊天']);
  });

  it('mergeScenes：预设 + 自定义 + 句子场景，去重保序', () => {
    const r = mergeScenes(['旅行出行', '自定义X'], ['自定义Y', '日常交流']);
    expect(r[0]).toBe('日常交流');
    expect(r).toContain('旅行出行');
    expect(r).toContain('自定义X');
    expect(r).toContain('自定义Y');
    expect(r.filter((x) => x === '日常交流')).toHaveLength(1);
  });

  it('renameSceneInList / removeSceneFromList', () => {
    expect(renameSceneInList(['工作沟通', '日常交流'], '工作沟通', '职场沟通')).toEqual(['职场沟通', '日常交流']);
    expect(removeSceneFromList(['工作沟通', '日常交流'], '工作沟通')).toEqual(['日常交流']);
  });

  it('filterUnassigned：返回未设置场景的句子', () => {
    const list = [make({ id: 1, scenes: ['工作沟通'] }), make({ id: 2, scenes: [] }), make({ id: 3 })];
    expect(filterUnassigned(list).map((s) => s.id)).toEqual([2, 3]);
  });

  it('buildSceneQueue：order 保持句库顺序，random 打乱但集合不变', () => {
    const list = [
      make({ id: 1, scenes: ['工作沟通'] }),
      make({ id: 2, scenes: ['工作沟通'] }),
      make({ id: 3, scenes: ['日常交流'] }),
    ];
    expect(buildSceneQueue(list, '工作沟通', 'order').map((s) => s.id)).toEqual([1, 2]);
    const random = buildSceneQueue(list, '工作沟通', 'random');
    expect(random.map((s) => s.id).sort()).toEqual([1, 2]);
    expect(random.length).toBe(2);
  });

  it('addScenes / removeScenes：批量并集去重 / 差集', () => {
    expect(addScenes(['工作沟通'], ['日常交流', '工作沟通'])).toEqual(['工作沟通', '日常交流']);
    expect(removeScenes(['工作沟通', '日常交流'], ['工作沟通'])).toEqual(['日常交流']);
  });
});
