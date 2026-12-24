import type { DoubaoFilterState } from './doubaoSelect';
import type { ExpressionMode, HintKind } from './expressionTrain';
import type { Sentence } from './types';

/**
 * 听说表达训练进度：只用 localStorage 独立保存，与 IndexedDB / SM-2 / 正式复习 / V1.4 训练记录完全隔离。
 * 只保存句子 ID，不保存英文/中文原文。
 */

export const EXPRESSION_SESSION_VERSION = 1;
export const EXPRESSION_HISTORY_MAX = 20;

const SESSION_KEY = 'myenglish.expression.session';
const HISTORY_KEY = 'myenglish.expression.history';

export interface ExpressionSession {
  version: number;
  mode: ExpressionMode;
  hintKind: HintKind;
  filters: DoubaoFilterState;
  randomOrder: boolean;
  queueIds: number[];
  idx: number;
  startedAt: number;
}

export interface ExpressionHistoryEntry {
  mode: ExpressionMode;
  startedAt: number;
  endedAt: number;
  sentenceCount: number;
  /** 本次训练队列的句子 ID（旧历史缺失；只存 ID，不存原文）。 */
  queueIds?: number[];
}

const MODES: ExpressionMode[] = ['listen', 'speak', 'recall'];
const HINTS: HintKind[] = ['first-words', 'first-letters', 'mask-keywords'];
const MASTERIES: DoubaoFilterState['mastery'][] = ['', 'unset', 'unfamiliar', 'basic', 'mastered'];

function isMode(v: unknown): v is ExpressionMode {
  return typeof v === 'string' && (MODES as string[]).includes(v);
}

function isHint(v: unknown): v is HintKind {
  return typeof v === 'string' && (HINTS as string[]).includes(v);
}

function isMasteryFilter(v: unknown): v is DoubaoFilterState['mastery'] {
  return typeof v === 'string' && (MASTERIES as string[]).includes(v);
}

function readJSON(key: string): unknown | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function normalizeFilters(raw: unknown): DoubaoFilterState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    keyword: typeof r.keyword === 'string' ? r.keyword : '',
    category: typeof r.category === 'string' ? r.category : '',
    scene: typeof r.scene === 'string' ? r.scene : '',
    songId: typeof r.songId === 'number' && Number.isInteger(r.songId) && r.songId > 0 ? r.songId : null,
    favoriteOnly: typeof r.favoriteOnly === 'boolean' ? r.favoriteOnly : false,
    mastery: isMasteryFilter(r.mastery) ? r.mastery : '',
  };
}

/** 恢复未完成会话；localStorage 不可用、JSON 损坏、版本不符、字段非法时返回 null。 */
export function restoreExpressionSession(): ExpressionSession | null {
  const raw = readJSON(SESSION_KEY);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== EXPRESSION_SESSION_VERSION) return null;
  if (!isMode(r.mode) || !isHint(r.hintKind)) return null;
  const filters = normalizeFilters(r.filters);
  if (!filters) return null;
  const queueIds = Array.isArray(r.queueIds)
    ? r.queueIds.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0)
    : [];
  const idx = typeof r.idx === 'number' && Number.isFinite(r.idx) && r.idx >= 0 ? Math.floor(r.idx) : 0;
  const startedAt = typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) ? r.startedAt : Date.now();
  return {
    version: EXPRESSION_SESSION_VERSION,
    mode: r.mode,
    hintKind: r.hintKind,
    filters,
    randomOrder: r.randomOrder === true,
    queueIds,
    idx,
    startedAt,
  };
}

/** 保存会话快照；localStorage 不可用 / 写入失败返回 false，不抛异常。 */
export function saveExpressionSession(session: ExpressionSession): boolean {
  return writeJSON(SESSION_KEY, session);
}

/** 清除未完成会话（完成训练后调用）。 */
export function clearExpressionSession(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** 按会话里的句子 ID 关联当前句库，返回仍存在的句子（保序、去重、跳过已删除）。 */
export function continueExpressionSession(session: ExpressionSession, sentences: Sentence[]): Sentence[] {
  const byId = new Map<number, Sentence>();
  for (const s of sentences) if (s.id != null) byId.set(s.id, s);
  const out: Sentence[] = [];
  const seen = new Set<number>();
  for (const id of session.queueIds) {
    const s = byId.get(id);
    if (!s || seen.has(id)) continue;
    seen.add(id);
    out.push(s);
  }
  return out;
}

/** 追加一条历史记录（最新在前），最多保留 20 条。 */
export function appendExpressionHistory(entry: ExpressionHistoryEntry): void {
  const list = loadExpressionHistory();
  list.unshift(entry);
  writeJSON(HISTORY_KEY, list.slice(0, EXPRESSION_HISTORY_MAX));
}

/** 读取历史记录（最多 20 条，最新在前）；损坏/非法项丢弃。 */
export function loadExpressionHistory(): ExpressionHistoryEntry[] {
  const raw = readJSON(HISTORY_KEY);
  if (!Array.isArray(raw)) return [];
  const out: ExpressionHistoryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (!isMode(r.mode)) continue;
    const startedAt = typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) ? r.startedAt : 0;
    const endedAt = typeof r.endedAt === 'number' && Number.isFinite(r.endedAt) ? r.endedAt : 0;
    const sentenceCount =
      typeof r.sentenceCount === 'number' && Number.isFinite(r.sentenceCount) && r.sentenceCount >= 0
        ? Math.floor(r.sentenceCount)
        : 0;
    const queueIds = Array.isArray(r.queueIds)
      ? r.queueIds.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0)
      : undefined;
    const entry: ExpressionHistoryEntry = { mode: r.mode, startedAt, endedAt, sentenceCount };
    if (queueIds && queueIds.length > 0) entry.queueIds = queueIds;
    out.push(entry);
  }
  return out.slice(0, EXPRESSION_HISTORY_MAX);
}
