/** 表达专题：localStorage 独立存储，只保存句子 ID，不复制句子原文。 */

import type { Sentence } from './types';

export interface Topic {
  id: number;
  name: string;
  sentenceIds: number[];
}

const STORAGE_KEY = 'myenglish.topics';

function readRaw(): unknown | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function writeAll(topics: Topic[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(topics));
  } catch {
    /* ignore */
  }
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function normalizeIds(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const x of v) {
    if (typeof x === 'number' && Number.isInteger(x) && x > 0 && !seen.has(x)) {
      seen.add(x);
      out.push(x);
    }
  }
  return out;
}

/** 读取全部专题（非法项丢弃、无效 ID 过滤、name 规范化）。 */
export function loadTopics(): Topic[] {
  const raw = readRaw();
  if (!Array.isArray(raw)) return [];
  const out: Topic[] = [];
  const seenIds = new Set<number>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'number' && Number.isInteger(r.id) && r.id > 0 ? r.id : undefined;
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    if (id === undefined || !name || seenIds.has(id)) continue;
    seenIds.add(id);
    out.push({ id, name, sentenceIds: normalizeIds(r.sentenceIds) });
  }
  return out;
}

function nextTopicId(topics: Topic[]): number {
  return topics.reduce((m, t) => Math.max(m, t.id), 0) + 1;
}

function normalizeName(name: string): string {
  return name.trim();
}

/** 新建专题；名称为空返回 null。 */
export function createTopic(name: string): Topic | null {
  if (!storageAvailable()) return null;
  const n = normalizeName(name);
  if (!n) return null;
  const topics = loadTopics();
  const topic: Topic = { id: nextTopicId(topics), name: n, sentenceIds: [] };
  topics.push(topic);
  writeAll(topics);
  return topic;
}

/** 重命名专题；名称为空或专题不存在返回 false。 */
export function renameTopic(id: number, name: string): boolean {
  if (!storageAvailable()) return false;
  const n = normalizeName(name);
  if (!n) return false;
  const topics = loadTopics();
  const t = topics.find((x) => x.id === id);
  if (!t) return false;
  t.name = n;
  writeAll(topics);
  return true;
}

/** 删除专题（只删专题，不删句库句子）。 */
export function deleteTopic(id: number): void {
  writeAll(loadTopics().filter((t) => t.id !== id));
}

/** 向专题添加句子（自动去重，无效 id 忽略）。 */
export function addSentenceToTopic(topicId: number, sentenceId: number): void {
  if (!Number.isInteger(sentenceId) || sentenceId <= 0) return;
  const topics = loadTopics();
  const t = topics.find((x) => x.id === topicId);
  if (!t) return;
  if (t.sentenceIds.includes(sentenceId)) return;
  t.sentenceIds.push(sentenceId);
  writeAll(topics);
}

/** 从专题移除句子。 */
export function removeSentenceFromTopic(topicId: number, sentenceId: number): void {
  const topics = loadTopics();
  const t = topics.find((x) => x.id === topicId);
  if (!t) return;
  t.sentenceIds = t.sentenceIds.filter((x) => x !== sentenceId);
  writeAll(topics);
}

/** 按专题 ID 获取专题。 */
export function getTopicById(id: number): Topic | null {
  return loadTopics().find((t) => t.id === id) ?? null;
}

/** 根据句子 ID 查询所属专题（一句话可属于多个专题）。 */
export function getTopicsBySentenceId(sentenceId: number): Topic[] {
  return loadTopics().filter((t) => t.sentenceIds.includes(sentenceId));
}

/** 删除句子后，从所有专题清除该句子 ID（避免悬空引用）。 */
export function removeSentenceFromAllTopics(sentenceId: number): void {
  const topics = loadTopics().map((t) => ({
    ...t,
    sentenceIds: t.sentenceIds.filter((x) => x !== sentenceId),
  }));
  writeAll(topics);
}

/** 按专题过滤句子：topic 为 null 返回全部；否则只保留专题内的句子（无效 ID 自动忽略）。 */
export function filterByTopic(sentences: Sentence[], topic: Topic | null): Sentence[] {
  if (!topic) return sentences;
  const set = new Set(topic.sentenceIds);
  return sentences.filter((s) => s.id != null && set.has(s.id));
}

/** 专题专项练习的单句标记（仅本次会话，不写库）。 */
export type TopicMark = 'known' | 'again';

export interface TopicReviewSummary {
  total: number;
  known: number;
  again: number;
  unmarked: number;
}

/** 汇总专题练习结果：会 / 还需练 / 未标记。 */
export function summarizeTopicResult(marks: Record<number, TopicMark>, total: number): TopicReviewSummary {
  const known = Object.values(marks).filter((m) => m === 'known').length;
  const again = Object.values(marks).filter((m) => m === 'again').length;
  return { total, known, again, unmarked: Math.max(0, total - known - again) };
}
