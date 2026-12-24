import { describe, expect, it } from 'vitest';
import { normalizeSentence } from '../src/backup';
import type { Sentence } from '../src/types';

function makeExport(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    zh: '你好',
    en: 'Hello',
    category: '日常交流',
    note: '',
    createdAt: 1000,
    updatedAt: 1000,
    interval: 1,
    ease: 2.5,
    reps: 1,
    lapses: 0,
    wrongCount: 0,
    nextReviewAt: 2000,
    ...overrides,
  };
}

describe('backup.normalizeSentence（links 往返）', () => {
  it('有关联关系的句子：保留 id 与 links', () => {
    const s = normalizeSentence(makeExport({ links: [{ targetId: 2, type: 'scene', order: 0 }] }));
    expect(s).not.toBeNull();
    expect(s!.id).toBe(1);
    expect(s!.links).toEqual([{ targetId: 2, type: 'scene', order: 0 }]);
  });

  it('多条关联关系恢复，且重复条目被去重', () => {
    const s = normalizeSentence(
      makeExport({
        links: [
          { targetId: 2, type: 'scene', order: 0 },
          { targetId: 3, type: 'dialog', order: 1 },
          { targetId: 2, type: 'scene', order: 0 },
        ],
      }),
    );
    expect(s!.links).toEqual([
      { targetId: 2, type: 'scene', order: 0 },
      { targetId: 3, type: 'dialog', order: 1 },
    ]);
  });

  it('空关联关系恢复为空数组', () => {
    const s = normalizeSentence(makeExport({ links: [] }));
    expect(s!.links).toEqual([]);
  });

  it('旧版备份没有 links 字段时，不产生 links', () => {
    const s = normalizeSentence(makeExport({}));
    expect(s!.links).toBeUndefined();
  });

  it('非法/悬空 link 条目被过滤，不产生脏数据', () => {
    const s = normalizeSentence(
      makeExport({
        links: [
          { targetId: 2, type: 'scene', order: 0 },
          { targetId: 0, type: 'scene', order: 0 },
          { targetId: 3, type: 'bogus', order: 0 },
          { targetId: 'x', type: 'scene', order: 0 },
        ],
      }),
    );
    expect(s!.links).toEqual([{ targetId: 2, type: 'scene', order: 0 }]);
  });

  it('完整往返：导出 → 规范化 → 再规范化，links 内容一致', () => {
    const exported = makeExport({ links: [{ targetId: 2, type: 'dialog', order: 3 }] });
    const first = normalizeSentence(exported);
    const second = normalizeSentence(JSON.parse(JSON.stringify(first)));
    expect(second!.id).toBe(first!.id);
    expect(second!.links).toEqual(first!.links);
  });

  it('similar / synonym 备份与恢复往返正常', () => {
    const exported = makeExport({
      links: [
        { targetId: 2, type: 'similar', order: 0 },
        { targetId: 3, type: 'synonym', order: 0 },
        { targetId: 4, type: 'dialog', order: 1 },
      ],
    });
    const first = normalizeSentence(exported);
    const second = normalizeSentence(JSON.parse(JSON.stringify(first)));
    expect(second!.links).toEqual(first!.links);
    expect(second!.links).toEqual([
      { targetId: 2, type: 'similar', order: 0 },
      { targetId: 3, type: 'synonym', order: 0 },
      { targetId: 4, type: 'dialog', order: 1 },
    ]);
  });

  it('旧类型与新增类型同时保留，旧备份仍兼容', () => {
    const s = normalizeSentence(
      makeExport({
        links: [
          { targetId: 2, type: 'scene', order: 0 },
          { targetId: 3, type: 'expression', order: 0 },
          { targetId: 4, type: 'similar', order: 0 },
          { targetId: 5, type: 'synonym', order: 0 },
        ],
      }),
    );
    expect(s!.links).toEqual([
      { targetId: 2, type: 'scene', order: 0 },
      { targetId: 3, type: 'expression', order: 0 },
      { targetId: 4, type: 'similar', order: 0 },
      { targetId: 5, type: 'synonym', order: 0 },
    ]);
    // 旧备份（无 links）仍不产生 links
    expect(normalizeSentence(makeExport({}))!.links).toBeUndefined();
  });

  it('恢复后每个 link.targetId 都能在恢复集合中解析到（可正常读取）', () => {
    const exportData = [
      makeExport({ id: 1, en: 'A', links: [{ targetId: 2, type: 'scene', order: 0 }] }),
      makeExport({ id: 2, en: 'B', links: [{ targetId: 1, type: 'scene', order: 0 }] }),
    ];
    const restored = exportData.map((r) => normalizeSentence(r)) as Sentence[];
    const ids = new Set(restored.map((s) => s.id));
    for (const s of restored) {
      for (const l of s.links ?? []) {
        expect(ids.has(l.targetId)).toBe(true);
      }
    }
  });
});
