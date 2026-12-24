import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function read(rel: string): string {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

function readVueFiles(): { path: string; text: string }[] {
  const root = fileURLToPath(new URL('../src', import.meta.url));
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.vue'))
    .map((d) => {
      const p = (d.parentPath || root) + '\\' + d.name;
      return { path: p, text: readFileSync(p, 'utf8') };
    });
}

describe('V1.7 优化四：整体质量检查（发布前门禁）', () => {
  it('所有静态 router-link 目标都对应已定义路由', () => {
    const routerSrc = read('../src/router.ts');
    const routes = [...routerSrc.matchAll(/path: '([^']+)'/g)].map((m) => m[1]);
    expect(routes.length).toBeGreaterThanOrEqual(15);
    const missing: string[] = [];
    for (const file of readVueFiles()) {
      for (const m of file.text.matchAll(/to="(\/[^"?#]*)/g)) {
        if (!routes.includes(m[1])) missing.push(`${m[1]} in ${file.path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('关键路由与页面文件都在（首页 / 句库 / 音乐 / 学习 / 我的 / 复习 / 训练 / 专题 / 豆包 / 表达 / 常用表达）', () => {
    const routerSrc = read('../src/router.ts');
    for (const p of [
      '/',
      '/library',
      '/songs',
      '/learn',
      '/profile',
      '/review',
      '/training',
      '/topics',
      '/topic-review',
      '/doubao',
      '/expression',
      '/expressions',
      '/review-stats',
      '/favorites',
      '/scenes',
    ]) {
      expect(routerSrc).toContain(`'${p}'`);
    }
    for (const f of [
      '../src/views/HomeView.vue',
      '../src/views/LibraryView.vue',
      '../src/views/SongsView.vue',
      '../src/views/LearningView.vue',
      '../src/views/ProfileView.vue',
      '../src/views/ReviewView.vue',
      '../src/views/TrainingView.vue',
      '../src/views/TopicView.vue',
      '../src/views/TopicReviewView.vue',
      '../src/views/DoubaoView.vue',
      '../src/views/ExpressionView.vue',
      '../src/views/ExpressionHubView.vue',
      '../src/views/ReviewStatsView.vue',
      '../src/views/FavoritesView.vue',
      '../src/views/ScenesView.vue',
    ]) {
      expect(read(f).length).toBeGreaterThan(100);
    }
  });

  it('底部导航 5 个入口，首页快捷入口 4 个', () => {
    const nav = read('../src/components/BottomNav.vue');
    expect([...nav.matchAll(/label: '([^']+)'/g)].map((m) => m[1])).toEqual([
      '首页',
      '句库',
      '音乐',
      '学习',
      '我的',
    ]);
    const home = read('../src/views/HomeView.vue');
    const start = home.indexOf('class="panel quick"');
    const quick = home.slice(start, home.indexOf('</div>', start));
    expect(quick.match(/<router-link/g)?.length).toBe(4);
  });

  it('IndexedDB 仍是 v3 / 4 张表，没有更高版本（不重置、不迁移）', () => {
    const db = read('../src/db.ts');
    expect(db).toContain("super('myenglish-db')");
    for (const t of ['sentences', 'songs', 'songSentences', 'trainings']) {
      expect(db).toContain(`${t}:`);
    }
    expect(db).toContain('this.version(3)');
    expect(db).not.toContain('this.version(4)');
    expect(db).not.toContain('this.version(5)');
    // 不删库/不重置
    expect(db).not.toContain('deleteDatabase');
    expect(db).not.toContain('.clear(');
  });

  it('Service Worker / PWA 只处理静态缓存与页面重载，不触碰用户数据', () => {
    const sw = read('../public/sw.js');
    expect(sw).not.toContain('indexedDB');
    expect(sw).not.toContain('localStorage');
    expect(sw).toContain('caches.open');
    const pwa = read('../src/pwa.ts');
    expect(pwa).not.toContain('indexedDB');
    expect(pwa).not.toContain('localStorage');
    expect(pwa).not.toContain('deleteDatabase');
    expect(pwa).not.toContain('caches.delete');
  });

  it('备份导出仍为 version 3，包含 sentences / songs / songSentences / trainings', () => {
    const p = read('../src/views/ProfileView.vue');
    expect(p).toContain('version: 3');
    for (const k of ['sentences:', 'songs:', 'songSentences:', 'trainings:']) {
      expect(p).toContain(k);
    }
    // 导入兼容旧备份（无 songs / trainings 的旧版本）
    expect(p).toContain('hasSongs');
    expect(p).toContain('hasTrainings');
    expect(p).toContain('normalizeSentence');
  });

  it('SM-2 调度与正式复习统计口径文件保持存在（本阶段未改动）', () => {
    expect(read('../src/scheduler.ts')).toContain('export function nextReview');
    expect(read('../src/sentenceState.ts')).toContain('export function buildFormalReviewUpdate');
    expect(read('../src/reviewStats.ts')).toContain('export function computeFormalReviewStats');
    // 复习统计只由 reviewDaily 明细与 reviewTotal 计算
    const rs = read('../src/reviewStats.ts');
    expect(rs).toContain('reviewDaily');
    expect(rs).toContain('reviewTotal');
  });

  it('GitHub Pages 部署 workflow 关键配置完整', () => {
    const wf = read('../.github/workflows/deploy-myenglish.yml');
    for (const s of [
      'branches: [main]',
      'workflow_dispatch',
      'contents: read',
      'pages: write',
      'id-token: write',
      'actions/checkout',
      'pnpm/action-setup',
      'version: 11.28.5',
      'actions/setup-node',
      'pnpm install --frozen-lockfile',
      'pnpm run build',
      'touch dist/.nojekyll',
      'actions/configure-pages',
      'actions/upload-pages-artifact',
      'actions/deploy-pages',
      'github-pages',
      'path: dist',
    ]) {
      expect(wf).toContain(s);
    }
  });

  it('前三阶段关键能力均在（首页简化 / 多句关联 / 学习中心）', () => {
    expect(read('../src/sentenceLinks.ts')).toContain('addLinkEntries');
    expect(read('../src/store/useSentences.ts')).toContain('async function addLinks(');
    expect(read('../src/views/LearningView.vue')).toContain('1. 自由练习');
    expect(read('../src/views/LearningView.vue')).toContain('4. 专项训练');
    expect(read('../src/views/TrainingView.vue')).toContain('听说表达训练');
    expect(read('../src/views/TrainingView.vue')).not.toContain('/doubao');
  });
});
