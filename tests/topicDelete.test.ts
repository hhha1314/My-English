import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

describe('专题删除：页面内二次确认（不依赖原生 confirm）', () => {
  const src = read('../src/views/TopicView.vue');

  it('专题页不再使用浏览器原生 window.confirm / window.alert', () => {
    expect(src).not.toContain('window.confirm');
    expect(src).not.toContain('window.alert');
  });

  it('删除按钮采用二次确认：先变「确认删除」，再点才调用 deleteTopic', () => {
    expect(src).toContain('deletingId');
    expect(src).toContain('确认删除');
    expect(src).toContain('deleteTopic(t.id)');
    // 第一次点击只进入待确认状态，不直接删除
    expect(src).toMatch(/if \(deletingId\.value !== t\.id\)/);
  });
});
