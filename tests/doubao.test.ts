import { describe, expect, it } from 'vitest';
import { buildDoubaoCopyText, buildDoubaoPrompt, dedupeSentences, DOUBAO_WEB_URL, DOUBAO_PROMPT_HEAD } from '../src/doubao';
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
    interval: 3,
    ease: 2.5,
    reps: 2,
    lapses: 0,
    wrongCount: 0,
    nextReviewAt: 0,
    reviewTotal: 5,
    links: [],
    ...overrides,
  };
}

describe('V1.5 豆包陪练：句子去重与文本', () => {
  it('dedupeSentences 按英文原句去重，保留首次出现顺序，跳过空英文', () => {
    const list = [
      make({ id: 1, en: 'Hello' }),
      make({ id: 2, en: '  hello ' }),
      make({ id: 3, en: 'How are you?' }),
      make({ id: 4, en: '' }),
      make({ id: 5, en: 'HELLO' }),
    ];
    expect(dedupeSentences(list).map((s) => s.id)).toEqual([1, 3]);
  });

  it('buildDoubaoCopyText 输出编号英文原句 + 中文释义，句子之间空行分隔', () => {
    const text = buildDoubaoCopyText([
      make({ id: 1, en: 'Hello', zh: '你好' }),
      make({ id: 2, en: 'Bye', zh: '' }),
    ]);
    expect(text).toBe('1. Hello\n   你好\n\n2. Bye');
  });

  it('buildDoubaoCopyText 自动去重，空选择返回空字符串', () => {
    const text = buildDoubaoCopyText([make({ id: 1, en: 'Hello' }), make({ id: 2, en: 'hello' })]);
    expect(text).toBe('1. Hello\n   你好');
    expect(buildDoubaoCopyText([])).toBe('');
  });
});

describe('V1.5 豆包陪练：提示词生成', () => {
  it('包含默认要求与「我的练习句子」以及选中句子', () => {
    const prompt = buildDoubaoPrompt([make({ id: 1, en: 'Nice to meet you.', zh: '很高兴认识你' })]);
    expect(prompt).toContain('你是一位英语口语陪练老师。');
    expect(prompt).toContain('1. 尽量使用英语交流。');
    expect(prompt).toContain('10. 根据我的回答自然延伸对话。');
    expect(prompt).toContain('我的练习句子：');
    expect(prompt).toContain('1. Nice to meet you.\n   很高兴认识你');
    expect(prompt.startsWith(DOUBAO_PROMPT_HEAD)).toBe(true);
  });

  it('未选择句子时给出占位文本，不编造句子', () => {
    const prompt = buildDoubaoPrompt([]);
    expect(prompt).toContain('（尚未选择句子）');
    expect(prompt).toContain('我的练习句子：');
  });

  it('选中重复句子时提示词里只出现一次', () => {
    const prompt = buildDoubaoPrompt([
      make({ id: 1, en: 'Hello' }),
      make({ id: 2, en: 'hello ' }),
    ]);
    expect(prompt.match(/^1\. Hello$/gm)).toHaveLength(1);
    expect(prompt).not.toContain('2. hello');
  });

  it('DOUBAO_WEB_URL 指向豆包官网聊天页', () => {
    expect(DOUBAO_WEB_URL).toContain('doubao.com');
    expect(DOUBAO_WEB_URL).toContain('/chat/');
  });
});

describe('V1.5 豆包陪练：只读，不影响任何复习数据', () => {
  it('生成文本与提示词不修改句子对象，也不包含 SM-2 / 复习统计字段', () => {
    const s = Object.freeze(make({ id: 1, en: 'Hello', zh: '你好' })) as Sentence;
    const snapshot = JSON.stringify(s);
    const text = buildDoubaoCopyText([s]);
    const prompt = buildDoubaoPrompt([s]);
    expect(JSON.stringify(s)).toBe(snapshot);
    for (const field of ['reviewTotal', 'reviewDaily', 'lastReviewedAt', 'nextReviewAt', 'reps', 'ease', 'wrongCount']) {
      expect(text).not.toContain(field);
      expect(prompt).not.toContain(field);
    }
  });
});
