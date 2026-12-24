import { describe, expect, it } from 'vitest';
import {
  buildBlindPlayList,
  buildExpressionHint,
  buildExpressionQueue,
  canPlayExpressionAudio,
  getExpressionCardFace,
  HINT_KINDS,
  HINT_KIND_LABELS,
} from '../src/expressionTrain';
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

describe('V1.6 表达训练：卡片正反面与播放权限', () => {
  it('盲听：正面为空，揭示后显示英文 + 中文', () => {
    const s = make({ en: 'Nice to meet you.', zh: '很高兴认识你。' });
    expect(getExpressionCardFace(s, 'listen', 'first-words', false)).toEqual({
      prompt: '',
      answer: 'Nice to meet you.',
      answerZh: '很高兴认识你。',
      showAnswer: false,
    });
    expect(getExpressionCardFace(s, 'listen', 'first-words', true).showAnswer).toBe(true);
  });

  it('主动表达：正面为中文，揭示后显示英文（不再重复中文）', () => {
    const s = make({ en: 'Nice to meet you.', zh: '很高兴认识你。' });
    const face = getExpressionCardFace(s, 'speak', 'first-words', false);
    expect(face.prompt).toBe('很高兴认识你。');
    expect(face.answer).toBe('Nice to meet you.');
    expect(face.answerZh).toBe('');
    expect(face.showAnswer).toBe(false);
  });

  it('回忆：正面为英文提示，揭示后显示完整英文 + 中文', () => {
    const s = make({ en: 'Nice to meet you.', zh: '很高兴认识你。' });
    const face = getExpressionCardFace(s, 'recall', 'first-letters', true);
    expect(face.prompt).toBe(buildExpressionHint('Nice to meet you.', 'first-letters'));
    expect(face.answer).toBe('Nice to meet you.');
    expect(face.answerZh).toBe('很高兴认识你。');
    expect(face.showAnswer).toBe(true);
  });

  it('播放权限：盲听始终可播；主动表达 / 回忆仅揭示后可播', () => {
    expect(canPlayExpressionAudio('listen', false)).toBe(true);
    expect(canPlayExpressionAudio('listen', true)).toBe(true);
    expect(canPlayExpressionAudio('speak', false)).toBe(false);
    expect(canPlayExpressionAudio('speak', true)).toBe(true);
    expect(canPlayExpressionAudio('recall', false)).toBe(false);
    expect(canPlayExpressionAudio('recall', true)).toBe(true);
  });
});

describe('V1.6 表达训练：英文提示生成器', () => {
  it('首词提示：保留开头 2 个单词，其余打码', () => {
    expect(buildExpressionHint('Nice to meet you', 'first-words')).toBe('Nice to ___ ___');
    expect(buildExpressionHint('Hello', 'first-words')).toBe('Hello');
  });

  it('首字母提示：每个词保留首字母，其余字母用下划线，标点保留', () => {
    expect(buildExpressionHint('Nice to meet', 'first-letters')).toBe('N___ t_ m___');
    expect(buildExpressionHint('Hello, world!', 'first-letters')).toBe('H____, w____!');
  });

  it('关键词掩码：保留虚词，掩码实义词', () => {
    expect(buildExpressionHint('Nice to meet you', 'mask-keywords')).toBe('___ to ___ you');
  });

  it('关键词掩码：整句没有虚词时保留首词作为线索', () => {
    expect(buildExpressionHint('Hello world', 'mask-keywords')).toBe('Hello ___');
    expect(buildExpressionHint('Hello', 'mask-keywords')).toBe('Hello');
  });

  it('空字符串返回空提示', () => {
    expect(buildExpressionHint('', 'first-words')).toBe('');
    expect(buildExpressionHint('   ', 'first-letters')).toBe('');
  });

  it('提示强度选项完整', () => {
    expect(HINT_KINDS).toEqual(['first-words', 'first-letters', 'mask-keywords']);
    expect(HINT_KIND_LABELS['first-words']).toBe('首词');
    expect(HINT_KIND_LABELS['first-letters']).toBe('首字母');
    expect(HINT_KIND_LABELS['mask-keywords']).toBe('关键词掩码');
  });
});

describe('V1.6 表达训练：队列构建（不修改入参）', () => {
  it('顺序模式返回相同顺序的副本', () => {
    const list = [make({ id: 1 }), make({ id: 2 }), make({ id: 3 })];
    const q = buildExpressionQueue(list, false);
    expect(q.map((s) => s.id)).toEqual([1, 2, 3]);
    expect(q).not.toBe(list);
  });

  it('随机模式长度与元素一致，只是顺序可能不同', () => {
    const list = [make({ id: 1 }), make({ id: 2 }), make({ id: 3 }), make({ id: 4 })];
    const q = buildExpressionQueue(list, true);
    expect(q).toHaveLength(4);
    expect([...q].sort((a, b) => (a.id ?? 0) - (b.id ?? 0))).toEqual(list);
    expect(list.map((s) => s.id)).toEqual([1, 2, 3, 4]); // 入参未变
  });
});

describe('V1.6 表达训练：盲听连续播放列表', () => {
  it('从当前句开始按队列顺序播放到末尾，语言固定 en-US', () => {
    const list = [make({ id: 1, en: 'A' }), make({ id: 2, en: 'B' }), make({ id: 3, en: 'C' })];
    const items = buildBlindPlayList(list, 1);
    expect(items.map((x) => x.text)).toEqual(['B', 'C']);
    expect(items.every((x) => x.lang === 'en-US')).toBe(true);
  });

  it('下标越界时夹紧到队列范围', () => {
    const list = [make({ id: 1, en: 'A' }), make({ id: 2, en: 'B' })];
    expect(buildBlindPlayList(list, 99).map((x) => x.text)).toEqual(['B']);
    expect(buildBlindPlayList(list, -1).map((x) => x.text)).toEqual(['A', 'B']);
  });

  it('空队列返回空列表', () => {
    expect(buildBlindPlayList([], 0)).toEqual([]);
  });
});

describe('V1.6 表达训练：提示生成器专项（标点 / 缩写 / 数字 / 连字符 / 撇号）', () => {
  it('首词提示：被掩码词的尾随标点保留', () => {
    expect(buildExpressionHint('Nice, to meet you?', 'first-words')).toBe('Nice, to ___ ___?');
  });

  it('首词提示：前导标点保留（如引号、括号）', () => {
    expect(buildExpressionHint('"Hello" my friend', 'first-words')).toBe('"Hello" my ___');
  });

  it('首字母提示：保留词长、内部撇号与尾随标点', () => {
    expect(buildExpressionHint("don't stop", 'first-letters')).toBe("d__'_ s___");
  });

  it('首字母提示：连字符保留在正确位置', () => {
    expect(buildExpressionHint('well-known fact', 'first-letters')).toBe('w___-_____ f___');
  });

  it('首字母提示：缩写与数字保持结构', () => {
    expect(buildExpressionHint('Mr. Smith has 3 cats.', 'first-letters')).toBe('M_. S____ h__ 3 c___.');
  });

  it('关键词掩码：缩略形式视为结构词保留，标点不丢', () => {
    expect(buildExpressionHint("I don't like waiting.", 'mask-keywords')).toBe("I don't ___ ___.");
  });

  it('关键词掩码：被掩码词的尾随标点保留', () => {
    expect(buildExpressionHint('She reads books.', 'mask-keywords')).toBe('She ___ ___.');
  });

  it('关键词掩码：整句无结构词时保留首词（长句）', () => {
    expect(buildExpressionHint('Practice makes perfect', 'mask-keywords')).toBe('Practice ___ ___');
  });

  it('三种提示都与原句保持相同词数与标点结构（可回看原句核对）', () => {
    const en = 'Nice, to meet you.';
    const fw = buildExpressionHint(en, 'first-words').split(/\s+/);
    const fl = buildExpressionHint(en, 'first-letters').split(/\s+/);
    const mk = buildExpressionHint(en, 'mask-keywords').split(/\s+/);
    expect(fw.length).toBe(4);
    expect(fl.length).toBe(4);
    expect(mk.length).toBe(4);
    // 标点结构对齐：第 1 词带逗号、第 4 词带句号
    expect(fw[0]).toBe('Nice,');
    expect(fw[3].endsWith('.')).toBe(true);
    expect(fl[0]).toBe('N___,');
    expect(mk[3].endsWith('.')).toBe(true);
  });

  it('异常输入：空串、纯空格、纯标点都返回空或原样', () => {
    expect(buildExpressionHint('', 'first-words')).toBe('');
    expect(buildExpressionHint('   ', 'first-letters')).toBe('');
    expect(buildExpressionHint('!!!', 'first-words')).toBe('!!!');
    expect(buildExpressionHint('---', 'mask-keywords')).toBe('---');
  });
});
