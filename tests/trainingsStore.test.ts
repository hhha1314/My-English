import { beforeEach, describe, expect, it, vi } from 'vitest';

// 模拟 @/db：训练表未就绪（trainings 为 undefined），验证不再静默失败。
vi.mock('@/db', () => {
  const db = { trainings: undefined };
  return {
    db,
    trainingsTablesReady: () => !!db.trainings,
  };
});

import { createPinia, setActivePinia } from 'pinia';
import { useTrainings } from '../src/store/useTrainings';

describe('useTrainings 错误处理（修复：训练无记录）', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('训练表未就绪时 startTraining 抛出明确错误并写入 error', async () => {
    const store = useTrainings();
    await expect(
      store.startTraining({ type: 'favorite', scopeName: '收藏·随机', sentenceIds: [1] }),
    ).rejects.toThrow('数据库尚未升级');
    expect(store.error).toBe('数据库尚未升级，请刷新页面后重试');
  });

  it('训练表未就绪时 completeTraining 同样抛出明确错误', async () => {
    const store = useTrainings();
    await expect(store.completeTraining(1, 3)).rejects.toThrow('数据库尚未升级');
  });
});
