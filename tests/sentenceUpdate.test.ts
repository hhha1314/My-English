import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

// 模拟 IndexedDB 的结构化克隆：Proxy 会抛 DataCloneError（与真机报错一致）。
const writes: unknown[] = [];

vi.mock('@/db', () => {
  const sentences = {
    update: async (_id: number, patch: unknown) => {
      structuredClone(patch);
      writes.push(patch);
    },
    add: async (value: unknown) => {
      structuredClone(value);
      writes.push(value);
      return 1;
    },
    orderBy: () => ({ reverse: () => ({ toArray: async () => [] }) }),
  };
  return { db: { sentences } };
});

import { createPinia, setActivePinia } from 'pinia';
import { useSentences } from '../src/store/useSentences';

describe('句库编辑保存（修复 DataCloneError）', () => {
  beforeEach(() => {
    writes.length = 0;
    setActivePinia(createPinia());
  });

  it('update 把响应式 form（含 Proxy 数组 scenes）转成纯对象写入，可被结构化克隆', async () => {
    const store = useSentences();
    const form = reactive({ zh: ' 你好 ', en: ' Hello ', category: '', note: ' 备注 ', scenes: ['日常交流'] });
    await store.update(1, { ...form });
    expect(writes.length).toBe(1);
    const patch = writes[0] as Record<string, unknown>;
    expect(patch.zh).toBe('你好');
    expect(patch.en).toBe('Hello');
    expect(patch.note).toBe('备注');
    expect(patch.scenes).toEqual(['日常交流']);
    expect(Object.prototype.toString.call(patch.scenes)).toBe('[object Array]');
    expect(patch.category).toBe('其他');
    expect(typeof patch.updatedAt).toBe('number');
  });

  it('update 只写白名单字段，忽略其余属性', async () => {
    const store = useSentences();
    const patch = { zh: '你好', en: 'Hello', category: '其他', note: '', scenes: [], favorite: true } as never;
    await store.update(1, patch);
    expect(writes[0]).not.toHaveProperty('favorite');
  });

  it('add 同样写入可克隆的纯对象', async () => {
    const store = useSentences();
    const form = reactive({ zh: '你好', en: 'Hello', category: '其他', note: '', scenes: ['工作沟通'] });
    await store.add({ ...form });
    const value = writes[0] as Record<string, unknown>;
    expect(value.scenes).toEqual(['工作沟通']);
    expect(value.reps).toBe(0);
  });
});
