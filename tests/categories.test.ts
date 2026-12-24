import { describe, expect, it } from 'vitest';
import { FALLBACK_CATEGORY, mergeCategories, PRESET_CATEGORIES } from '../src/categories';

describe('categories', () => {
  it('预设与自定义、旧分类合并且去重', () => {
    const r = mergeCategories(['未分类'], ['自定义A', '日常交流']);
    expect(r).toContain('日常交流');
    expect(r).toContain('自定义A');
    expect(r).toContain('未分类');
    expect(r).toContain(FALLBACK_CATEGORY);
    expect(r.filter((x) => x === '日常交流')).toHaveLength(1);
  });

  it('预设包含八个分类且「其他」为兜底', () => {
    expect(PRESET_CATEGORIES).toHaveLength(8);
    expect(PRESET_CATEGORIES[PRESET_CATEGORIES.length - 1]).toBe(FALLBACK_CATEGORY);
  });
});
