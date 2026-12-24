import type { Sentence } from './types';

/** 三种训练模式：盲听 / 中文主动表达 / 英文提示回忆。 */
export type ExpressionMode = 'listen' | 'speak' | 'recall';

/** 英文提示强度（仅 recall 模式使用）。 */
export type HintKind = 'first-words' | 'first-letters' | 'mask-keywords';

export const HINT_KIND_LABELS: Record<HintKind, string> = {
  'first-words': '首词',
  'first-letters': '首字母',
  'mask-keywords': '关键词掩码',
};

export const HINT_KINDS: HintKind[] = ['first-words', 'first-letters', 'mask-keywords'];

export interface ExpressionCardFace {
  /** 正面提示：盲听为空；主动表达为中文；回忆为英文提示 */
  prompt: string;
  /** 揭示后的英文原句 */
  answer: string;
  /** 揭示后的中文释义（主动表达模式已在正面显示中文，此处为空） */
  answerZh: string;
  showAnswer: boolean;
}

/**
 * 生成三种训练模式的卡片正反面（纯函数，不修改任何状态）。
 *  - listen（盲听）：正面为空，只放音频；揭示后显示英文 + 中文；
 *  - speak（主动表达）：正面为中文，揭示后显示英文；
 *  - recall（回忆）：正面为英文提示，揭示后显示完整英文 + 中文。
 */
export function getExpressionCardFace(
  s: Pick<Sentence, 'en' | 'zh'>,
  mode: ExpressionMode,
  hintKind: HintKind,
  revealed: boolean,
): ExpressionCardFace {
  if (mode === 'speak') {
    return { prompt: s.zh, answer: s.en, answerZh: '', showAnswer: revealed };
  }
  if (mode === 'recall') {
    return {
      prompt: buildExpressionHint(s.en, hintKind),
      answer: s.en,
      answerZh: s.zh,
      showAnswer: revealed,
    };
  }
  return { prompt: '', answer: s.en, answerZh: s.zh, showAnswer: revealed };
}

/** 是否允许播放英文：盲听始终可播；主动表达 / 回忆只在揭示答案后可播（避免提前泄题）。 */
export function canPlayExpressionAudio(mode: ExpressionMode, revealed: boolean): boolean {
  return mode === 'listen' || revealed;
}

function wordsOf(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/**
 * 把 token 拆成「前导标点 + 核心(字母数字) + 尾随标点」三段，
 * 掩码只作用于核心，前导/尾随标点原样保留（不破坏句子结构）。
 */
function splitToken(token: string): { lead: string; core: string; trail: string } {
  const first = token.search(/[A-Za-z0-9]/);
  if (first === -1) return { lead: '', core: '', trail: token };
  let last = token.length - 1;
  while (last >= first && !/[A-Za-z0-9]/.test(token[last])) last -= 1;
  return {
    lead: token.slice(0, first),
    core: token.slice(first, last + 1),
    trail: token.slice(last + 1),
  };
}

/** 首字母提示：保留首个字母，其余字母用下划线；数字、撇号、连字符等原样保留。 */
function firstLetterHint(core: string): string {
  let firstLetterSeen = false;
  return core.replace(/[A-Za-z]/g, (ch) => {
    if (!firstLetterSeen) {
      firstLetterSeen = true;
      return ch;
    }
    return '_';
  });
}

/** 结构词（虚词 + 常见缩写/缩略形式），关键词掩码时保留这些词作线索。 */
const STOPWORDS = new Set([
  'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'but',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
  'with', 'have', 'has', 'had', 'do', 'does', 'did', 'not',
  // 常见缩略形式（wordKey 会去掉撇号，故按去掉撇号后的形式收录）
  'im', 'dont', 'cant', 'wont', 'isnt', 'arent', 'wasnt', 'werent',
  'didnt', 'doesnt', 'havent', 'hasnt', 'hadnt',
  'youre', 'were', 'theyre', 'lets', 'thats', 'whats', 'whos',
  'ive', 'youve', 'weve', 'theyve', 'ill', 'youll', 'well', 'theyll',
]);

function wordKey(token: string): string {
  return token.toLowerCase().replace(/[^a-z]/g, '');
}

/** 把核心词打码为一个固定长度的空（`___`），前导/尾随标点由 splitToken 另行拼接。 */
function blankCore(): string {
  return '___';
}

/**
 * 英文提示生成器（纯函数，不修改入参）：
 *  - first-words（首词）：保留开头 2 个单词，其余词打码为 `___`（标点保留）；
 *  - first-letters（首字母）：每个词保留首字母，其余字母用 `_`（词语长度与内部标点保留）；
 *  - mask-keywords（关键词掩码）：保留结构词，把实义词打码为 `___`（标点保留）；
 *    若句子中没有可保留的结构词，则保留首词作为线索。
 * 三种提示都保持与原文相同的词序、词数与标点结构，便于回看原句核对。
 */
export function buildExpressionHint(en: string, kind: HintKind): string {
  const toks = wordsOf(en);
  if (toks.length === 0) return '';

  if (kind === 'first-words') {
    const keep = Math.min(2, toks.length);
    return toks
      .map((t, i) => {
        if (i < keep) return t;
        const p = splitToken(t);
        return p.core ? p.lead + blankCore() + p.trail : t;
      })
      .join(' ');
  }

  if (kind === 'first-letters') {
    return toks
      .map((t) => {
        const p = splitToken(t);
        if (!p.core) return t;
        return p.lead + firstLetterHint(p.core) + p.trail;
      })
      .join(' ');
  }

  // mask-keywords：保留结构词，掩码关键词
  const marked = toks.map((t) => {
    const p = splitToken(t);
    if (!p.core) return { text: t, kept: false, isWord: false };
    const isStop = STOPWORDS.has(wordKey(p.core));
    return {
      text: isStop ? t : p.lead + blankCore() + p.trail,
      kept: isStop,
      isWord: true,
    };
  });
  const keptWords = marked.filter((m) => m.isWord && m.kept).length;
  if (keptWords === 0) {
    // 整句没有结构词：保留首词作为线索，其余词打码
    return toks
      .map((t, i) => {
        if (i === 0) return t;
        const p = splitToken(t);
        return p.core ? p.lead + blankCore() + p.trail : t;
      })
      .join(' ');
  }
  return marked.map((m) => m.text).join(' ');
}

/** 构建训练队列：顺序或随机（Fisher–Yates），不修改入参数组。 */
export function buildExpressionQueue(list: Sentence[], random: boolean): Sentence[] {
  const a = [...list];
  if (random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }
  return a;
}

/** 连续播放条目（只包含文本与语言，供 speech.ts 的 playQueue 使用）。 */
export interface BlindPlayItem {
  text: string;
  lang: 'en-US';
}

/** 构建盲听连续播放列表：从当前句子开始，按队列顺序播放到末尾。 */
export function buildBlindPlayList(list: Sentence[], fromIndex: number): BlindPlayItem[] {
  if (list.length === 0) return [];
  const start = Math.max(0, Math.min(Math.floor(fromIndex), list.length - 1));
  return list.slice(start).map((s) => ({ text: s.en, lang: 'en-US' as const }));
}
