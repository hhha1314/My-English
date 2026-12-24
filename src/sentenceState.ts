import type { MasteryLevel, ReviewGrade, Sentence } from './types';
import { nextReview } from './scheduler';
import { appendReviewDaily } from './reviewLog';

/** 是否为新句（从未进入正式 SM-2 复习）。
 * 只用 reps 与 lapses 判断；不参考 wrongCount（随时练 practice() 答错也会 +wrongCount，但不代表进入正式复习）。 */
export function isNewSentence(s: Pick<Sentence, 'reps' | 'lapses'>): boolean {
  return s.reps === 0 && s.lapses === 0;
}

/** 今日到期复习句：已进入正式复习且已到期（含遗忘句）。 */
export function filterReviewDue(sentences: Sentence[], now: number): Sentence[] {
  return sentences.filter((s) => s.nextReviewAt <= now && !isNewSentence(s));
}

/** 新句待学习：尚未正式复习且已到期（新句 nextReviewAt=创建时刻，默认即到期）。 */
export function filterNewDue(sentences: Sentence[], now: number): Sentence[] {
  return sentences.filter((s) => s.nextReviewAt <= now && isNewSentence(s));
}

/** 是否属于错句本（错句状态以 wrongCount>0 表示，不另建错句表）。 */
export function isWrongSentence(s: Pick<Sentence, 'wrongCount'>): boolean {
  return s.wrongCount > 0;
}

/** 错句本句子：仅 wrongCount>0。 */
export function filterWrong(sentences: Sentence[]): Sentence[] {
  return sentences.filter(isWrongSentence);
}

/** 是否为收藏句子（旧数据无 favorite 字段视为未收藏）。 */
export function isFavoriteSentence(s: Pick<Sentence, 'favorite'>): boolean {
  return s.favorite === true;
}

/** 收藏句子：仅 favorite===true。 */
export function filterFavorite(sentences: Sentence[]): Sentence[] {
  return sentences.filter(isFavoriteSentence);
}

/** 收藏切换后的值（重复点击不会产生重复数据，只是来回切换布尔值）。 */
export function nextFavoriteState(current: boolean | undefined): boolean {
  return !(current === true);
}

/** 收藏专项复习的两种队列来源。 */
export type FavoritePracticeMode = 'random' | 'category';

function shuffleArr<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 构建收藏专项复习队列（仅收藏句子）：
 *  - random：随机打乱后取最多 10 条；
 *  - category：按所选分类过滤。
 * 不改变任何句子的复习状态 / SM-2 / 掌握度。
 */
export function buildFavoriteQueue(
  sentences: Sentence[],
  mode: FavoritePracticeMode,
  category: string,
): Sentence[] {
  const fav = filterFavorite(sentences);
  if (mode === 'category') return fav.filter((s) => s.category === category);
  return shuffleArr(fav).slice(0, 10);
}

/** 练习来源：quick=随机/分类（不改错句状态）；wrong=错句本重练。 */
export type PracticeSource = 'quick' | 'wrong';

/**
 * 练习后 wrongCount 的新值（不涉及 SM-2 字段）：
 *  - Forgot(again)：两种来源都 +1（继续留在错句本）；
 *  - 错句本模式下 Good/Easy：清零（视为已掌握，离开错句本）；
 *  - 随机/分类（quick）答对、Difficult：不变。
 */
export function nextWrongCount(
  currentWrongCount: number,
  grade: ReviewGrade,
  source: PracticeSource = 'quick',
): number {
  const cur = currentWrongCount ?? 0;
  if (grade === 'again') return cur + 1;
  if (source === 'wrong' && (grade === 'good' || grade === 'easy')) return 0;
  return cur;
}

/** 随时练/错句本重练要写回数据库的字段：只有 updatedAt，必要时加 wrongCount；绝不包含 SM-2 字段。 */
export function practiceUpdate(
  currentWrongCount: number,
  grade: ReviewGrade,
  source: PracticeSource = 'quick',
): Partial<Sentence> {
  const update: Partial<Sentence> = { updatedAt: Date.now() };
  const next = nextWrongCount(currentWrongCount, grade, source);
  if (next !== (currentWrongCount ?? 0)) update.wrongCount = next;
  return update;
}

/** 已掌握（最小可行启发式）：当前连续成功复习 ≥3 次，且不在错句本（wrongCount===0）。 */
export function isMasteredSentence(s: Pick<Sentence, 'reps' | 'wrongCount'>): boolean {
  return s.reps >= 3 && (s.wrongCount ?? 0) === 0;
}

/**
 * 单句累计正式复习次数：
 *  - 有 reviewTotal 时直接使用；
 *  - 旧数据没有 reviewTotal 时，用 reps + lapses 作为近似初始值。
 */
export function formalReviewCount(s: Pick<Sentence, 'reviewTotal' | 'reps' | 'lapses'>): number {
  const total = s.reviewTotal;
  return typeof total === 'number' && Number.isFinite(total) && total >= 0
    ? total
    : (s.reps ?? 0) + (s.lapses ?? 0);
}

/** 一次正式复习后的累计正式复习次数（基于复习前的句子状态 +1）。 */
export function nextFormalReviewTotal(s: Pick<Sentence, 'reviewTotal' | 'reps' | 'lapses'>): number {
  return formalReviewCount(s) + 1;
}

/**
 * 正式复习的完整写回内容：SM-2 由 nextReview 计算（算法未改），并让 reviewTotal +1。
 * 仅正式复习调用（到期复习 / 新句学习）；practice() 不使用本函数。
 */
export function buildFormalReviewUpdate(s: Sentence, grade: ReviewGrade, now = Date.now()): Partial<Sentence> {
  const r = nextReview(
    { interval: s.interval, ease: s.ease, reps: s.reps, lapses: s.lapses, wrongCount: s.wrongCount },
    grade,
    now,
  );
  return {
    interval: r.interval,
    ease: r.ease,
    reps: r.reps,
    lapses: r.lapses,
    wrongCount: r.wrongCount,
    nextReviewAt: r.nextReviewAt,
    reviewTotal: nextFormalReviewTotal(s),
    // 以下两个字段只记录正式复习明细（供复习统计使用），不参与 SM-2 计算
    lastReviewedAt: now,
    reviewDaily: appendReviewDaily(s.reviewDaily, grade, now),
    updatedAt: now,
  };
}

/** 学习统计（首页 / 我的统一口径）。 */
export interface StudyStats {
  total: number;
  mastered: number;
  wrong: number;
  newCount: number;
  reviewDueCount: number;
  todayNew: number;
  formalReviewTotal: number;
}

export function computeStudyStats(sentences: Sentence[], now = Date.now()): StudyStats {
  const today = new Date(now).toDateString();
  let mastered = 0;
  let wrong = 0;
  let newCount = 0;
  let reviewDueCount = 0;
  let todayNew = 0;
  let formalReviewTotal = 0;
  for (const s of sentences) {
    if (isMasteredSentence(s)) mastered += 1;
    if (isWrongSentence(s)) wrong += 1;
    if (s.nextReviewAt <= now) {
      if (isNewSentence(s)) newCount += 1;
      else reviewDueCount += 1;
    }
    if (new Date(s.createdAt).toDateString() === today) todayNew += 1;
    formalReviewTotal += formalReviewCount(s);
  }
  return {
    total: sentences.length,
    mastered,
    wrong,
    newCount,
    reviewDueCount,
    todayNew,
    formalReviewTotal,
  };
}

/** 复习记忆方向：默认英→中；中→英用于主动回忆英文表达。 */
export type ReviewDirection = 'en-zh' | 'zh-en';

export interface ReviewCardFace {
  prompt: string;
  answer: string;
  showAnswer: boolean;
  hint: string;
}

/**
 * 复习卡片正反面内容：
 *  - en-zh：正面英文，答案中文；
 *  - zh-en：正面中文，答案英文；
 *  - bilingual=true（错句本）：始终同时显示英文/中文，不受方向与揭示状态影响。
 */
export function getReviewCardFace(
  s: Pick<Sentence, 'en' | 'zh'>,
  direction: ReviewDirection,
  revealed: boolean,
  bilingual = false,
): ReviewCardFace {
  if (bilingual) {
    return { prompt: s.en, answer: s.zh, showAnswer: true, hint: '' };
  }
  if (direction === 'zh-en') {
    return {
      prompt: s.zh,
      answer: s.en,
      showAnswer: revealed,
      hint: '点按卡片显示英文',
    };
  }
  return {
    prompt: s.en,
    answer: s.zh,
    showAnswer: revealed,
    hint: '点按卡片显示中文',
  };
}

/** 当前句是否允许播放英文：zh-en 模式必须揭示答案后；错句本/英→中保持原行为。 */
export function canPlayReviewAudio(
  direction: ReviewDirection,
  revealed: boolean,
  bilingual = false,
): boolean {
  return bilingual || direction === 'en-zh' || revealed;
}

/**
 * 是否允许「连续」播放：圆环/连续会读到后续未揭示句子的英文答案，
 * 因此 zh-en 模式不提供连续播放；错句本（双语显示）与英→中不受影响。
 */
export function canContinuousPlayAudio(direction: ReviewDirection, bilingual = false): boolean {
  return bilingual || direction === 'en-zh';
}

// ---- 掌握程度（三档，人工标注，与 SM-2 复习状态无关） ----
export const MASTERY_LEVELS: MasteryLevel[] = ['unfamiliar', 'basic', 'mastered'];

export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  unfamiliar: '不熟悉',
  basic: '基本掌握',
  mastered: '熟练掌握',
};

export function masteryLabel(level: MasteryLevel): string {
  return MASTERY_LABELS[level];
}

export function isMasteryLevel(v: unknown): v is MasteryLevel {
  return v === 'unfamiliar' || v === 'basic' || v === 'mastered';
}

export function filterByMastery(sentences: Sentence[], level: MasteryLevel): Sentence[] {
  return sentences.filter((s) => s.mastery === level);
}

export function filterUnsetMastery(sentences: Sentence[]): Sentence[] {
  return sentences.filter((s) => s.mastery == null);
}

export interface MasteryStats {
  unset: number;
  unfamiliar: number;
  basic: number;
  mastered: number;
}

export function countByMastery(sentences: Sentence[]): MasteryStats {
  const stats: MasteryStats = { unset: 0, unfamiliar: 0, basic: 0, mastered: 0 };
  for (const s of sentences) {
    if (s.mastery === 'unfamiliar') stats.unfamiliar += 1;
    else if (s.mastery === 'basic') stats.basic += 1;
    else if (s.mastery === 'mastered') stats.mastered += 1;
    else stats.unset += 1;
  }
  return stats;
}
