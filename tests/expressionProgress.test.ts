import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendExpressionHistory,
  clearExpressionSession,
  continueExpressionSession,
  EXPRESSION_HISTORY_MAX,
  EXPRESSION_SESSION_VERSION,
  loadExpressionHistory,
  restoreExpressionSession,
  saveExpressionSession,
  type ExpressionSession,
} from '../src/expressionProgress';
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

function baseSession(overrides: Partial<ExpressionSession> = {}): ExpressionSession {
  return {
    version: EXPRESSION_SESSION_VERSION,
    mode: 'listen',
    hintKind: 'first-words',
    filters: { keyword: '', category: '', scene: '', songId: null, favoriteOnly: false, mastery: '' },
    randomOrder: false,
    queueIds: [1, 2, 3],
    idx: 1,
    startedAt: 1700000000000,
    ...overrides,
  };
}

function makeSentence(id: number): Sentence {
  return {
    id,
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
  };
}

describe('V1.6 表达训练进度：会话保存与恢复', () => {
  it('会话保存与恢复往返一致', () => {
    const s = baseSession({ mode: 'speak', idx: 2 });
    expect(saveExpressionSession(s)).toBe(true);
    expect(restoreExpressionSession()).toEqual(s);
  });

  it('三种模式均能恢复', () => {
    for (const mode of ['listen', 'speak', 'recall'] as const) {
      saveExpressionSession(baseSession({ mode }));
      expect(restoreExpressionSession()?.mode).toBe(mode);
    }
  });

  it('提示强度恢复', () => {
    saveExpressionSession(baseSession({ hintKind: 'mask-keywords' }));
    expect(restoreExpressionSession()?.hintKind).toBe('mask-keywords');
  });

  it('筛选条件恢复（分类 / 场景 / 歌曲 / 收藏 / 掌握程度 / 关键词）', () => {
    const s = baseSession({
      filters: {
        keyword: 'hello',
        category: '工作沟通',
        scene: '日常交流',
        songId: 7,
        favoriteOnly: true,
        mastery: 'basic',
      },
    });
    saveExpressionSession(s);
    expect(restoreExpressionSession()?.filters).toEqual(s.filters);
  });

  it('随机顺序恢复', () => {
    saveExpressionSession(baseSession({ randomOrder: true }));
    expect(restoreExpressionSession()?.randomOrder).toBe(true);
  });

  it('当前句子位置恢复', () => {
    saveExpressionSession(baseSession({ idx: 4 }));
    expect(restoreExpressionSession()?.idx).toBe(4);
  });

  it('非法 JSON 返回 null', () => {
    storage._map.set('myenglish.expression.session', '{bad json');
    expect(restoreExpressionSession()).toBeNull();
  });

  it('版本不匹配返回 null', () => {
    const s = { ...baseSession(), version: 99 };
    storage._map.set('myenglish.expression.session', JSON.stringify(s));
    expect(restoreExpressionSession()).toBeNull();
  });

  it('localStorage 不可用时：恢复返回 null、保存返回 false、清除/追加不抛错', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(restoreExpressionSession()).toBeNull();
    expect(saveExpressionSession(baseSession())).toBe(false);
    expect(() => clearExpressionSession()).not.toThrow();
    expect(() => appendExpressionHistory({ mode: 'listen', startedAt: 1, endedAt: 2, sentenceCount: 3 })).not.toThrow();
    expect(loadExpressionHistory()).toEqual([]);
  });

  it('localStorage 写入失败时保存返回 false，不抛错', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    });
    expect(saveExpressionSession(baseSession())).toBe(false);
  });
});

describe('V1.6 表达训练进度：继续上次训练', () => {
  it('按句子 ID 关联当前句库，已删除句子跳过、保序去重', () => {
    const s = baseSession({ queueIds: [1, 2, 3, 4, 1] });
    const sentences = [makeSentence(1), makeSentence(3), makeSentence(5)];
    const q = continueExpressionSession(s, sentences);
    expect(q.map((x) => x.id)).toEqual([1, 3]);
  });

  it('原队列句子全部已删除时返回空数组', () => {
    const s = baseSession({ queueIds: [1, 2] });
    expect(continueExpressionSession(s, [makeSentence(9)])).toEqual([]);
  });
});

describe('V1.6 表达训练进度：历史记录', () => {
  it('历史记录追加到最前', () => {
    appendExpressionHistory({ mode: 'listen', startedAt: 1, endedAt: 2, sentenceCount: 3 });
    appendExpressionHistory({ mode: 'speak', startedAt: 3, endedAt: 4, sentenceCount: 5 });
    const list = loadExpressionHistory();
    expect(list).toHaveLength(2);
    expect(list[0].mode).toBe('speak');
    expect(list[1].mode).toBe('listen');
  });

  it('历史记录最多保留 20 条，最新在前', () => {
    for (let i = 1; i <= 25; i++) {
      appendExpressionHistory({ mode: 'listen', startedAt: i, endedAt: i + 1, sentenceCount: i });
    }
    const list = loadExpressionHistory();
    expect(list).toHaveLength(EXPRESSION_HISTORY_MAX);
    expect(list[0].sentenceCount).toBe(25);
    expect(list[list.length - 1].sentenceCount).toBe(6);
  });

  it('损坏的历史项被丢弃', () => {
    storage._map.set(
      'myenglish.expression.history',
      JSON.stringify([{ mode: 'listen', startedAt: 1, endedAt: 2, sentenceCount: 3 }, { mode: 'bad', startedAt: 9 }]),
    );
    expect(loadExpressionHistory()).toEqual([{ mode: 'listen', startedAt: 1, endedAt: 2, sentenceCount: 3 }]);
  });

  it('完成训练后清除未完成会话（不影响历史）', () => {
    saveExpressionSession(baseSession());
    appendExpressionHistory({ mode: 'recall', startedAt: 5, endedAt: 6, sentenceCount: 4 });
    clearExpressionSession();
    expect(restoreExpressionSession()).toBeNull();
    expect(loadExpressionHistory()).toHaveLength(1);
  });

  it('历史记录保存与恢复 queueIds（只存句子 ID，保序）', () => {
    appendExpressionHistory({
      mode: 'listen',
      startedAt: 1,
      endedAt: 2,
      sentenceCount: 3,
      queueIds: [10, 20, 30],
    });
    const list = loadExpressionHistory();
    expect(list[0].queueIds).toEqual([10, 20, 30]);
  });

  it('旧历史（无 queueIds）兼容：queueIds 为 undefined，不报错', () => {
    storage._map.set(
      'myenglish.expression.history',
      JSON.stringify([{ mode: 'speak', startedAt: 1, endedAt: 2, sentenceCount: 3 }]),
    );
    const list = loadExpressionHistory();
    expect(list[0].queueIds).toBeUndefined();
  });

  it('queueIds 非法值被过滤，历史仍保留 20 条上限', () => {
    appendExpressionHistory({
      mode: 'recall',
      startedAt: 1,
      endedAt: 2,
      sentenceCount: 2,
      queueIds: [1, -2, 0, 3, 3],
    });
    expect(loadExpressionHistory()[0].queueIds).toEqual([1, 3, 3]);
    for (let i = 0; i < 30; i++) {
      appendExpressionHistory({ mode: 'listen', startedAt: i, endedAt: i + 1, sentenceCount: i });
    }
    expect(loadExpressionHistory()).toHaveLength(EXPRESSION_HISTORY_MAX);
  });
});

describe('V1.6 表达训练进度：数据隔离', () => {
  it('进度模块不依赖数据库 / store，不写句子与 SM-2 字段', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/expressionProgress.ts', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/from ['"]@\/db['"]/);
    expect(src).not.toMatch(/from ['"]\.\/db['"]/);
    expect(src).not.toMatch(/useSentences|useTrainings|useSongs/);
    expect(src).not.toMatch(/\bdb\.(sentences|trainings|songs|songSentences)\b/);
    for (const field of ['reviewTotal', 'nextReviewAt', 'wrongCount', 'reps', 'ease', 'lapses', 'reviewDaily', 'lastReviewedAt', 'interval']) {
      expect(src).not.toContain(field);
    }
  });
});
