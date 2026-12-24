import type { Sentence } from './types';
import { formalReviewCount } from './sentenceState';
import { localDateKey } from './reviewLog';

export interface DailyReviewPoint {
  /** 本地日期 YYYY-MM-DD */
  date: string;
  count: number;
}

export interface FormalReviewStats {
  /** 累计正式复习次数（全部句子的 reviewTotal 之和） */
  totalReviews: number;
  /** 累计复习句子数（至少正式复习过 1 次的句子数） */
  reviewedSentences: number;
  /** 累计有效复习天数（有每日明细的日期数） */
  activeDays: number;
  /** 最近 days 天（含今日）每日正式复习次数，升序 */
  daily: DailyReviewPoint[];
  /** 最近 days 天合计次数 */
  rangeTotal: number;
  /** 正确率 0..1：非「忘记」评分占比；无评分明细时为 null */
  accuracy: number | null;
  /** 有评分明细的正式复习总次数 */
  gradedTotal: number;
  /** 最近一次正式复习时间戳；无记录为 null */
  lastReviewAt: number | null;
  /** 是否存在每日明细数据（本版本之前的累计数据没有明细） */
  hasDailyDetail: boolean;
}

/**
 * 正式复习统计（只统计正式 SM-2 复习，不含专项训练 / 练习 / 浏览 / 揭示答案）。
 *  - 累计次数与累计句数来自 reviewTotal（旧数据缺失时按 reps+lapses 近似，与现有口径一致）；
 *  - 每日趋势 / 有效天数 / 正确率 / 最近复习时间来自 reviewDaily 与 lastReviewedAt 明细，缺失时如实返回 null / 0。
 */
export function computeFormalReviewStats(sentences: Sentence[], days = 7, now = Date.now()): FormalReviewStats {
  let totalReviews = 0;
  let reviewedSentences = 0;
  let lastReviewAt = 0;
  let gradedTotal = 0;
  let again = 0;
  const dayCounts = new Map<string, number>();

  for (const s of sentences) {
    const count = formalReviewCount(s);
    totalReviews += count;
    if (count > 0) reviewedSentences += 1;

    if (
      typeof s.lastReviewedAt === 'number' &&
      Number.isFinite(s.lastReviewedAt) &&
      s.lastReviewedAt > lastReviewAt
    ) {
      lastReviewAt = s.lastReviewedAt;
    }

    const log = s.reviewDaily;
    if (!log) continue;
    for (const [day, c] of Object.entries(log)) {
      dayCounts.set(day, (dayCounts.get(day) ?? 0) + c.total);
      gradedTotal += c.total;
      again += c.again;
    }
  }

  const span = Math.max(1, Math.floor(days));
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);
  const daily: DailyReviewPoint[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const d = new Date(base.getTime());
    d.setDate(base.getDate() - i);
    const key = localDateKey(d.getTime());
    daily.push({ date: key, count: dayCounts.get(key) ?? 0 });
  }

  return {
    totalReviews,
    reviewedSentences,
    activeDays: dayCounts.size,
    daily,
    rangeTotal: daily.reduce((sum, p) => sum + p.count, 0),
    accuracy: gradedTotal === 0 ? null : (gradedTotal - again) / gradedTotal,
    gradedTotal,
    lastReviewAt: lastReviewAt > 0 ? lastReviewAt : null,
    hasDailyDetail: gradedTotal > 0,
  };
}
