import type { ReviewDailyLog, ReviewDayCount, ReviewGrade } from './types';

/** 本地日期键：YYYY-MM-DD（按手机本地时区，不用 UTC）。 */
export function localDateKey(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function emptyDayCount(): ReviewDayCount {
  return { total: 0, again: 0, hard: 0, good: 0, easy: 0 };
}

function isDateKey(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function toCount(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

/**
 * 校验并重建为全新纯对象。
 * 读到的明细可能是 Vue 响应式代理，写入 IndexedDB 前必须转成普通对象（否则 DataCloneError）。
 */
export function normalizeReviewDaily(raw: unknown): ReviewDailyLog {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: ReviewDailyLog = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isDateKey(key)) continue;
    if (!value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    const again = toCount(v.again);
    const hard = toCount(v.hard);
    const good = toCount(v.good);
    const easy = toCount(v.easy);
    const total = Math.max(toCount(v.total), again + hard + good + easy);
    out[key] = { total, again, hard, good, easy };
  }
  return out;
}

/**
 * 追加一次正式复习评分，返回全新纯对象（不修改入参）。
 * 只在正式 review() 路径使用，practice() 不调用。
 */
export function appendReviewDaily(
  log: ReviewDailyLog | undefined,
  grade: ReviewGrade,
  now: number,
): ReviewDailyLog {
  const out = normalizeReviewDaily(log);
  const key = localDateKey(now);
  const cur = out[key] ?? emptyDayCount();
  out[key] = {
    total: cur.total + 1,
    again: cur.again + (grade === 'again' ? 1 : 0),
    hard: cur.hard + (grade === 'hard' ? 1 : 0),
    good: cur.good + (grade === 'good' ? 1 : 0),
    easy: cur.easy + (grade === 'easy' ? 1 : 0),
  };
  return out;
}
