import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  addSentenceToTopic,
  createTopic,
  deleteTopic,
  getTopicById,
  getTopicsBySentenceId,
  filterByTopic,
  loadTopics,
  removeSentenceFromAllTopics,
  removeSentenceFromTopic,
  renameTopic,
  summarizeTopicResult,
} from '../src/topic';
import type { Sentence } from '../src/types';

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    _map: map,
  };
}

let storage: ReturnType<typeof makeStorage>;

beforeEach(() => {
  storage = makeStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('V1.7 表达专题（localStorage）', () => {
  it('新建专题并持久化（重新加载后数据保留）', () => {
    const t = createTopic('  点餐常用句  ');
    expect(t).not.toBeNull();
    expect(t!.name).toBe('点餐常用句');
    expect(t!.sentenceIds).toEqual([]);
    expect(loadTopics().map((x) => x.id)).toEqual([t!.id]);
  });

  it('空专题名称 / 纯空格返回 null，不创建', () => {
    expect(createTopic('')).toBeNull();
    expect(createTopic('   ')).toBeNull();
    expect(loadTopics()).toEqual([]);
  });

  it('重命名专题；空名称或不存在返回 false', () => {
    const t = createTopic('点餐')!;
    expect(renameTopic(t.id, ' 餐厅点餐 ')).toBe(true);
    expect(getTopicById(t.id)!.name).toBe('餐厅点餐');
    expect(renameTopic(t.id, '   ')).toBe(false);
    expect(renameTopic(9999, '不存在')).toBe(false);
  });

  it('删除专题：只删专题，句库句子不受影响（本模块只存 ID）', () => {
    const a = createTopic('A')!;
    createTopic('B');
    deleteTopic(a.id);
    expect(loadTopics().map((x) => x.name)).toEqual(['B']);
  });

  it('向专题添加句子并防止重复添加', () => {
    const t = createTopic('T')!;
    addSentenceToTopic(t.id, 1);
    addSentenceToTopic(t.id, 2);
    addSentenceToTopic(t.id, 1); // 重复
    expect(getTopicById(t.id)!.sentenceIds).toEqual([1, 2]);
  });

  it('无效句子 ID 被忽略', () => {
    const t = createTopic('T')!;
    addSentenceToTopic(t.id, 0);
    addSentenceToTopic(t.id, -1);
    addSentenceToTopic(t.id, 1.5 as unknown as number);
    expect(getTopicById(t.id)!.sentenceIds).toEqual([]);
  });

  it('从专题移除句子', () => {
    const t = createTopic('T')!;
    addSentenceToTopic(t.id, 1);
    addSentenceToTopic(t.id, 2);
    removeSentenceFromTopic(t.id, 1);
    expect(getTopicById(t.id)!.sentenceIds).toEqual([2]);
  });

  it('一个句子可属于多个专题（getTopicsBySentenceId）', () => {
    const a = createTopic('A')!;
    const b = createTopic('B')!;
    addSentenceToTopic(a.id, 9);
    addSentenceToTopic(b.id, 9);
    const topics = getTopicsBySentenceId(9);
    expect(topics.map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('删除句子后自动从所有专题清除该 ID', () => {
    const a = createTopic('A')!;
    const b = createTopic('B')!;
    addSentenceToTopic(a.id, 5);
    addSentenceToTopic(a.id, 6);
    addSentenceToTopic(b.id, 5);
    removeSentenceFromAllTopics(5);
    expect(getTopicById(a.id)!.sentenceIds).toEqual([6]);
    expect(getTopicById(b.id)!.sentenceIds).toEqual([]);
  });

  it('损坏 / 非法数据在 loadTopics 时被过滤', () => {
    storage._map.set(
      'myenglish.topics',
      JSON.stringify([
        { id: 1, name: '有效', sentenceIds: [1, -2, 0, 3, 3] },
        { id: 'x', name: '坏id' },
        { id: 2, name: '', sentenceIds: [] },
        { id: 3, name: 'A', sentenceIds: 'not-array' },
        { id: 1, name: '重复id' },
      ]),
    );
    const topics = loadTopics();
    expect(topics.map((x) => x.id)).toEqual([1, 3]);
    expect(topics[0].name).toBe('有效');
    expect(topics[0].sentenceIds).toEqual([1, 3]);
  });

  it('localStorage 不可用时：读取为空、操作不抛错', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadTopics()).toEqual([]);
    expect(createTopic('A')).toBeNull();
    expect(() => deleteTopic(1)).not.toThrow();
    expect(() => addSentenceToTopic(1, 2)).not.toThrow();
    expect(() => removeSentenceFromAllTopics(1)).not.toThrow();
  });

  it('一次向专题添加多个句子', () => {
    const t = createTopic('T')!;
    addSentenceToTopic(t.id, 1);
    addSentenceToTopic(t.id, 2);
    addSentenceToTopic(t.id, 3);
    expect(getTopicById(t.id)!.sentenceIds).toEqual([1, 2, 3]);
  });

  it('移除专题关联不删除原始句子：topic 模块不依赖句库 / 数据库', () => {
    const t = createTopic('T')!;
    addSentenceToTopic(t.id, 7);
    removeSentenceFromTopic(t.id, 7);
    expect(getTopicById(t.id)!.sentenceIds).toEqual([]);
    // 模块只读写 localStorage，不 import db / store，不触碰 Sentence
    const src = readFileSync(fileURLToPath(new URL('../src/topic.ts', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/from ['"]@\/db['"]/);
    expect(src).not.toMatch(/from ['"]\.\/db['"]/);
    expect(src).not.toMatch(/useSentences|useTrainings|useSongs/);
    expect(src).not.toMatch(/\bdb\.(sentences|trainings|songs|songSentences)\b/);
  });

  it('filterByTopic：topic 为 null 返回全部；否则只返回专题内有效句子', () => {
    const sentences = [
      { id: 1, en: 'A' },
      { id: 2, en: 'B' },
      { id: 3, en: 'C' },
    ] as Sentence[];
    const t = { id: 1, name: 'T', sentenceIds: [1, 99, 3] };
    expect(filterByTopic(sentences, null).map((s) => s.id)).toEqual([1, 2, 3]);
    expect(filterByTopic(sentences, t).map((s) => s.id)).toEqual([1, 3]); // 99 无效自动忽略
    expect(filterByTopic(sentences, { ...t, sentenceIds: [] }).map((s) => s.id)).toEqual([]);
  });

  it('summarizeTopicResult 汇总会 / 还需练 / 未标记', () => {
    expect(summarizeTopicResult({ 1: 'known', 2: 'again', 3: 'known' }, 5)).toEqual({
      total: 5,
      known: 2,
      again: 1,
      unmarked: 2,
    });
    expect(summarizeTopicResult({}, 4)).toEqual({ total: 4, known: 0, again: 0, unmarked: 4 });
  });

  it('专题复习视图不写 mastery / reviewDaily / lastReviewedAt，不调用正式复习逻辑', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/views/TopicReviewView.vue', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/setMastery|store\.review\(|store\.practice\(|buildFormalReviewUpdate|nextReview\b/);
    expect(src).not.toContain('reviewDaily');
    expect(src).not.toContain('lastReviewedAt');
    expect(src).not.toContain('reviewTotal');
  });
});
