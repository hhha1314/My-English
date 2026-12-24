import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateCalls: Array<{ id: number; patch: Record<string, unknown> }> = [];
const putCalls: Array<Record<string, unknown>> = [];
let library: Array<Record<string, unknown>> = [];

vi.mock('@/db', () => ({
  db: {
    sentences: {
      get: vi.fn(async (id: number) => library.find((s) => s.id === id)),
      put: vi.fn(async (s: Record<string, unknown>) => {
        putCalls.push(s);
      }),
      update: vi.fn(async (id: number, patch: Record<string, unknown>) => {
        updateCalls.push({ id, patch });
      }),
      add: vi.fn(async () => 1),
      orderBy: () => ({ reverse: () => ({ toArray: async () => [...library] }) }),
    },
  },
}));

import { createPinia, setActivePinia } from 'pinia';
import { useSentences } from '../src/store/useSentences';

const SM2_FIELDS = ['reps', 'interval', 'ease', 'lapses', 'nextReviewAt', 'reviewTotal', 'wrongCount', 'reviewDaily', 'lastReviewedAt'];

describe('V1.6 训练闭环：收藏 / 掌握程度只写目标字段', () => {
  beforeEach(() => {
    updateCalls.length = 0;
    putCalls.length = 0;
    library = [
      {
        id: 1,
        zh: '你好',
        en: 'Hello',
        category: '其他',
        note: '',
        createdAt: 0,
        updatedAt: 0,
        interval: 3,
        ease: 2.5,
        reps: 2,
        lapses: 1,
        wrongCount: 0,
        nextReviewAt: 1000,
        favorite: false,
      },
    ];
    setActivePinia(createPinia());
  });

  it('setMastery(id, unfamiliar) 只写 mastery，不写 SM-2 / 复习字段', async () => {
    const store = useSentences();
    await store.setMastery(1, 'unfamiliar');
    const last = updateCalls.at(-1)!;
    expect(last.patch).toEqual({ mastery: 'unfamiliar' });
    for (const f of SM2_FIELDS) expect(last.patch).not.toHaveProperty(f);
  });

  it('setMastery(id, null) 删除 mastery 字段，不改变其它字段', async () => {
    const store = useSentences();
    library[0] = { ...library[0], mastery: 'unfamiliar' };
    await store.setMastery(1, null);
    expect(putCalls).toHaveLength(1);
    expect('mastery' in putCalls[0]).toBe(false);
    expect(putCalls[0].id).toBe(1);
    expect(putCalls[0].reps).toBe(2);
  });

  it('toggleFavorite 只写 favorite，不写 SM-2 / 复习字段', async () => {
    const store = useSentences();
    await store.load();
    await store.toggleFavorite(1);
    const last = updateCalls.at(-1)!;
    expect(last.patch).toEqual({ favorite: true });
    for (const f of SM2_FIELDS) expect(last.patch).not.toHaveProperty(f);
  });
});
