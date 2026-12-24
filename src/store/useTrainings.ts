import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { db, trainingsTablesReady } from '@/db';
import { computeTrainingStats, countByType } from '@/training';
import type { TrainingRecord, TrainingType } from '@/types';

export interface StartTrainingInput {
  type: TrainingType;
  scopeName: string;
  sentenceIds: number[];
}

function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}

function ensureReady(): void {
  if (!trainingsTablesReady()) {
    throw new Error('数据库尚未升级，请刷新页面后重试');
  }
}

export const useTrainings = defineStore('trainings', () => {
  const records = ref<TrainingRecord[]>([]);
  const loaded = ref(false);
  const error = ref('');

  async function load(): Promise<void> {
    try {
      if (!trainingsTablesReady()) {
        error.value = '数据库尚未升级，请刷新页面后重试';
        loaded.value = true;
        return;
      }
      records.value = await db.trainings.orderBy('startedAt').reverse().toArray();
      loaded.value = true;
      error.value = '';
    } catch (e) {
      error.value = toError(e).message;
      loaded.value = true;
    }
  }

  async function startTraining(input: StartTrainingInput): Promise<number> {
    try {
      ensureReady();
      const now = Date.now();
      const id = await db.trainings.add({
        type: input.type,
        scopeName: input.scopeName,
        sentenceIds: input.sentenceIds,
        startedAt: now,
        completedAt: 0,
        status: 'in-progress',
        completedCount: 0,
      });
      await load();
      return id;
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function completeTraining(id: number, completedCount: number): Promise<void> {
    try {
      ensureReady();
      await db.trainings.update(id, {
        status: 'completed',
        completedAt: Date.now(),
        completedCount,
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function replaceAll(list: TrainingRecord[]): Promise<void> {
    try {
      ensureReady();
      await db.transaction('rw', db.trainings, async () => {
        await db.trainings.clear();
        await db.trainings.bulkPut(list);
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  const stats = computed(() => computeTrainingStats(records.value));
  const typeCounts = computed(() => countByType(records.value));
  const recent = computed(() => records.value.slice(0, 10));

  return {
    records,
    loaded,
    error,
    load,
    startTraining,
    completeTraining,
    replaceAll,
    stats,
    typeCounts,
    recent,
  };
});
