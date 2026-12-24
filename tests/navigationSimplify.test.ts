import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadTopics } from '../src/topic';

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

/** 只取首页「快捷入口」面板，避免把统计卡片的链接算作快捷入口。 */
function homeQuickPanel(): string {
  const src = read('../src/views/HomeView.vue');
  const start = src.indexOf('class="panel quick"');
  expect(start).toBeGreaterThan(-1);
  const end = src.indexOf('</div>', start);
  return src.slice(start, end);
}

function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    _map: map,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('V1.7 优化一：首页快捷入口简化', () => {
  it('快捷入口只保留：记录新句子 / 开始训练 / 豆包陪练 / 我的表达专题', () => {
    const p = homeQuickPanel();
    expect(p).toContain('to="/library"');
    expect(p).toContain('记录新句子');
    expect(p).toContain('to="/training"');
    expect(p).toContain('开始训练');
    expect(p).toContain('to="/doubao"');
    expect(p).toContain('豆包陪练');
    expect(p).toContain('to="/topics"');
    expect(p).toContain('我的表达专题');
    // 快捷入口一共只剩 4 个
    expect(p.match(/<router-link/g)?.length).toBe(4);
  });

  it('首页不再有 常用表达 / 收藏 / 场景 / 听说表达 / 音乐 / 进入复习 的快捷入口', () => {
    const p = homeQuickPanel();
    for (const path of ['/expressions', '/favorites', '/scenes', '/songs', '/expression', '/review']) {
      expect(p).not.toContain(`to="${path}"`);
    }
  });

  it('仅取消首页入口，对应页面与路由都保留（功能不删）', () => {
    const router = read('../src/router.ts');
    for (const path of ['/expressions', '/favorites', '/scenes', '/songs', '/expression', '/review', '/topics']) {
      expect(router).toContain(`'${path}'`);
    }
  });
});

describe('V1.7 优化一：句库整合收藏 / 场景 / 关联检索', () => {
  const lib = read('../src/views/LibraryView.vue');

  it('收藏作为句库筛选条件', () => {
    expect(lib).toContain('activeFavoriteOnly');
    expect(lib).toMatch(/s\.favorite === true/);
    expect(lib).toContain('只看收藏');
  });

  it('使用场景筛选、关键词搜索、专题 / 分类 / 掌握筛选都保留', () => {
    expect(lib).toContain('activeScene');
    expect(lib).toContain('filterByScene');
    expect(lib).toContain('sentenceMatchesKeyword');
    expect(lib).toContain('activeTopicId');
    expect(lib).toContain('filterByTopic');
    expect(lib).toContain('activeCategory');
    expect(lib).toContain('activeMastery');
  });

  it('保留常用表达的关联检索能力：五种 links 类型都可在句库筛', () => {
    expect(lib).toContain('activeLinkType');
    for (const t of ['expression', 'similar', 'synonym', 'scene', 'dialog']) {
      expect(lib).toContain(`type: '${t}'`);
    }
    // 只读取 links，不写任何句子字段
    expect(lib).not.toMatch(/store\.(setMastery|review|practice)\b/);
  });
});

describe('V1.7 优化一：表达专题是否含系统预置', () => {
  it('专题模块没有预置专题清单，不会自动生成日常交流 / 商务英语 / 生活表达等专题', () => {
    const src = read('../src/topic.ts');
    expect(src).not.toContain('PRESET');
    expect(src).not.toContain('日常交流');
    expect(src).not.toContain('商务英语');
    expect(src).not.toContain('生活表达');
  });

  it('空 localStorage 时 loadTopics 返回空数组（不会写入任何预置专题）', () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    expect(loadTopics()).toEqual([]);
    expect(storage._map.size).toBe(0);
  });

  it('已有的用户专题与句子关联原样保留', () => {
    const storage = makeStorage();
    storage._map.set('myenglish.topics', JSON.stringify([{ id: 1, name: '点餐常用句', sentenceIds: [3, 7] }]));
    vi.stubGlobal('localStorage', storage);
    const topics = loadTopics();
    expect(topics).toEqual([{ id: 1, name: '点餐常用句', sentenceIds: [3, 7] }]);
    // 不会追加预置专题
    expect(topics).toHaveLength(1);
  });
});
