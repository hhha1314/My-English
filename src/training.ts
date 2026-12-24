import type { Sentence, TrainingRecord, TrainingType } from './types';

export const TRAINING_TYPE_LABELS: Record<TrainingType, string> = {
  favorite: '收藏',
  scene: '场景',
  song: '歌曲',
  mastery: '掌握程度',
};

export function typeLabel(type: TrainingType): string {
  return TRAINING_TYPE_LABELS[type];
}

export interface TrainingStats {
  todaySessions: number;
  todaySentences: number;
  totalSessions: number;
}

export function computeTrainingStats(records: TrainingRecord[], now = Date.now()): TrainingStats {
  const today = new Date(now).toDateString();
  let todaySessions = 0;
  let todaySentences = 0;
  let totalSessions = 0;
  for (const r of records) {
    if (r.status !== 'completed') continue;
    totalSessions += 1;
    if (new Date(r.completedAt).toDateString() === today) {
      todaySessions += 1;
      todaySentences += r.completedCount;
    }
  }
  return { todaySessions, todaySentences, totalSessions };
}

export function countByType(records: TrainingRecord[]): Record<TrainingType, number> {
  const out: Record<TrainingType, number> = { favorite: 0, scene: 0, song: 0, mastery: 0 };
  for (const r of records) if (r.status === 'completed') out[r.type] += 1;
  return out;
}

export interface ResolvedTraining {
  sentences: Sentence[];
  missing: number;
}

/** 按记录的 sentenceIds 关联当前句库句子；已删除的句子跳过并统计缺失数。 */
export function resolveTrainingSentences(record: TrainingRecord, sentences: Sentence[]): ResolvedTraining {
  const byId = new Map(sentences.map((s) => [s.id!, s] as const));
  const resolved: Sentence[] = [];
  for (const id of record.sentenceIds) {
    const s = byId.get(id);
    if (s) resolved.push(s);
  }
  return { sentences: resolved, missing: record.sentenceIds.length - resolved.length };
}
