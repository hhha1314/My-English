import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

describe('V1.7 优化三：底部导航整合为「学习」', () => {
  const nav = read('../src/components/BottomNav.vue');

  it('底部导航只剩 5 个入口，名称与顺序保持：首页 / 句库 / 音乐 / 学习 / 我的', () => {
    const labels = [...nav.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
    expect(labels).toEqual(['首页', '句库', '音乐', '学习', '我的']);

    const pairs = [...nav.matchAll(/name: '([^']+)',\s*path: '([^']+)'/g)].map((m) => [m[1], m[2]]);
    expect(pairs).toEqual([
      ['home', '/'],
      ['library', '/library'],
      ['songs', '/songs'],
      ['learn', '/learn'],
      ['profile', '/profile'],
    ]);
  });

  it('不再保留「训练」「复习」两个底部入口', () => {
    expect(nav).not.toContain("label: '训练'");
    expect(nav).not.toContain("label: '复习'");
    // 对应的页面与路由仍保留（只是不再占底部导航）
    const router = read('../src/router.ts');
    expect(router).toContain("path: '/training'");
    expect(router).toContain("path: '/review'");
    expect(router).toContain("path: '/learn'");
  });

  it('学习入口在复习 / 训练等子页面下保持高亮', () => {
    expect(nav).toContain("path: '/learn'");
    expect(nav).toMatch(/match: \[[^\]]*'\/review'[^\]]*'\/training'/);
    expect(nav).toContain('isActive');
  });

  it('首页快捷入口指向学习中心（开始学习 → /learn）', () => {
    const home = read('../src/views/HomeView.vue');
    const start = home.indexOf('class="panel quick"');
    const quick = home.slice(start, home.indexOf('</div>', start));
    expect(quick).toContain('to="/learn"');
    expect(quick).toContain('开始学习');
  });
});

describe('V1.7 优化三：学习中心四个入口', () => {
  const learn = read('../src/views/LearningView.vue');

  it('四个主要入口按顺序：1 自由练习 / 2 豆包陪练 / 3 定期复习 / 4 专项训练', () => {
    const i1 = learn.indexOf('1. 自由练习');
    const i2 = learn.indexOf('2. 豆包陪练');
    const i3 = learn.indexOf('3. 定期复习');
    const i4 = learn.indexOf('4. 专项训练');
    expect(i1).toBeGreaterThan(-1);
    expect(i2).toBeGreaterThan(-1);
    expect(i3).toBeGreaterThan(-1);
    expect(i4).toBeGreaterThan(-1);
    expect(i1).toBeLessThan(i2);
    expect(i2).toBeLessThan(i3);
    expect(i3).toBeLessThan(i4);
  });

  it('定期复习保留今日待复习与原有复习队列/操作（跳转 /review）', () => {
    expect(learn).toContain('to="/review"');
    expect(learn).toContain('to="/review?mode=new"');
    expect(learn).toContain('reviewDueCount');
    expect(learn).toContain('studyStats');
  });

  it('专项训练整合歌曲 / 场景 / 表达专题 / 相似同义表达等现有能力', () => {
    for (const to of [
      'to="/review?mode=song"',
      'to="/review?mode=scene"',
      'to="/topics"',
      'to="/expressions?dim=relation"',
      'to="/review?mode=favorite"',
      'to="/review?mode=wrong"',
      'to="/review?mode=mastery"',
    ]) {
      expect(learn).toContain(to);
    }
  });

  it('自由练习保留现有口语训练与听说表达训练', () => {
    expect(learn).toContain('to="/training"');
    expect(learn).toContain('to="/expression"');
  });

  it('豆包陪练保留现有网页版入口', () => {
    expect(learn).toContain('to="/doubao"');
  });

  it('学习中心自身只做导航，不写 SM-2 / 不调用复习或训练写入逻辑', () => {
    expect(learn).not.toMatch(/store\.(review|practice|setMastery|addLink|removeLink)\b/);
    expect(learn).not.toContain('reviewDaily');
    expect(learn).not.toContain('lastReviewedAt');
    expect(learn).not.toContain('nextReview');
    expect(learn).not.toContain('scheduler');
    expect(learn).not.toContain('db.');
    expect(learn).not.toMatch(/\.(insert|bulkPut|update)\(/);
  });
});

describe('V1.7 优化三：SM-2 / 统计口径保护（未改动）', () => {
  it('正式复习仍走 store.review，专项/错句/自由练习走 practice（不混用）', () => {
    const review = read('../src/views/ReviewView.vue');
    expect(review).toMatch(/mode\.value === 'due' \|\| mode\.value === 'new'\)\s*await store\.review\(/);
    expect(review).toContain("mode.value === 'wrong') await store.practice(s.id, g, 'wrong')");
    expect(review).toContain('else if (!noScore.value) await store.practice(s.id, g);');
  });

  it('歌曲 / 场景 / 收藏 / 掌握 / 历史专项复习为不评分模式（noScore）', () => {
    const review = read('../src/views/ReviewView.vue');
    expect(review).toMatch(/noScore = computed\(\(\) =>[\s\S]*?'favorite'[\s\S]*?'scene'[\s\S]*?'song'[\s\S]*?'mastery'[\s\S]*?'history'/);
  });

  it('自由练习（口语训练）不写正式复习统计', () => {
    const training = read('../src/views/TrainingView.vue');
    expect(training).not.toMatch(/store\.(review|practice|setMastery)\b/);
    expect(training).not.toContain('reviewDaily');
    expect(training).not.toContain('lastReviewedAt');
    expect(training).not.toContain('reviewTotal');
  });

  it('复习统计口径与调度器文件保持存在且未被本阶段改动（关键符号仍在）', () => {
    const scheduler = read('../src/scheduler.ts');
    expect(scheduler).toContain('export function nextReview');
    const stats = read('../src/reviewStats.ts');
    expect(stats).toContain('export function computeFormalReviewStats');
    const state = read('../src/sentenceState.ts');
    expect(state).toContain('export function buildFormalReviewUpdate');
  });
});

describe('V1.7 优化三：常用表达支持按维度直达（学习中心入口）', () => {
  it('ExpressionHubView 支持 ?dim=relation（映射 similar / synonym）', () => {
    const hub = read('../src/views/ExpressionHubView.vue');
    expect(hub).toContain('route.query.dim');
    expect(hub).toContain('DIM_QUERY');
    expect(hub).toContain("relation: 'relation'");
    expect(hub).toContain("similar: 'relation'");
    expect(hub).toContain("synonym: 'relation'");
  });
});

describe('V1.7 优化三：第二阶段多句关联能力保留', () => {
  it('sentenceLinks / store / SentenceDetail 的批量关联仍在', () => {
    expect(read('../src/sentenceLinks.ts')).toContain('addLinkEntries');
    expect(read('../src/store/useSentences.ts')).toContain('async function addLinks(');
    expect(read('../src/components/SentenceDetail.vue')).toContain('store.addLinks(');
  });
});

describe('V1.7 优化三：自由练习页（/training）布局顺序', () => {
  const training = read('../src/views/TrainingView.vue');

  it('盲听（听说表达训练）排第一，口语训练（听力 / 阅读 / 跟读）排在最后', () => {
    const h1 = training.indexOf('<h1>');
    const exp = training.indexOf('to="/expression"');
    const oral = training.indexOf('口语训练');
    expect(h1).toBeGreaterThan(-1);
    expect(exp).toBeGreaterThan(-1);
    expect(oral).toBeGreaterThan(-1);
    expect(h1).toBeLessThan(exp); // 标题后第一个入口是听说表达训练
    expect(exp).toBeLessThan(oral); // 口语训练整块在其后
    // 听力 / 阅读 / 跟读 三个模式仍在口语训练块内
    const oralBlock = training.slice(oral);
    expect(oralBlock).toContain('听力');
    expect(oralBlock).toContain('阅读');
    expect(oralBlock).toContain('跟读');
  });

  it('页面不再有豆包陪练入口（已收进学习中心）', () => {
    expect(training).not.toContain('/doubao');
    expect(training).not.toContain('豆包');
  });
});
