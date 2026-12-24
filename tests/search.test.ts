import { describe, expect, it } from 'vitest';
import { sentenceMatchesKeyword } from '../src/search';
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

describe('V1.2 统一搜索', () => {
  const byId = new Map<number, Sentence>([
    [1, make({ id: 1, en: 'Nice to meet you.', zh: '很高兴认识你。', category: '工作沟通', scenes: ['社交聊天'] })],
    [2, make({ id: 2, en: 'How are you?', zh: '你好吗？', category: '日常交流' })],
  ]);

  it('匹配英文 / 中文 / 分类 / 场景', () => {
    const s = byId.get(1)!;
    expect(sentenceMatchesKeyword(s, 'nice', byId)).toBe(true);
    expect(sentenceMatchesKeyword(s, '很高兴', byId)).toBe(true);
    expect(sentenceMatchesKeyword(s, '工作', byId)).toBe(true);
    expect(sentenceMatchesKeyword(s, '社交', byId)).toBe(true);
    expect(sentenceMatchesKeyword(s, '不存在的词', byId)).toBe(false);
  });

  it('匹配关联句子的中英文', () => {
    const a = make({ id: 1, en: 'A', zh: '甲', links: [{ targetId: 2, type: 'scene', order: 0 }] });
    const b = make({ id: 2, en: 'Good morning', zh: '早上好' });
    const map = new Map<number, Sentence>([[1, a], [2, b]]);
    expect(sentenceMatchesKeyword(a, 'morning', map)).toBe(true);
    expect(sentenceMatchesKeyword(a, '早上', map)).toBe(true);
    expect(sentenceMatchesKeyword(a, 'zzz', map)).toBe(false);
  });

  it('空关键字恒为真', () => {
    expect(sentenceMatchesKeyword(byId.get(1)!, '   ', byId)).toBe(true);
  });
});
