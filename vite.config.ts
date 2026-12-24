import { createHash } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import {
  assertPrecacheFiles,
  assertRenderedServiceWorker,
  buildPrecacheList,
  fillSwTemplate,
} from './src/pwaSwTemplate';

function swPrecachePlugin(): Plugin {
  let assets: string[] = [];
  let outDir = 'dist';
  return {
    name: 'myenglish-sw-precache',
    apply: 'build',
    configResolved(cfg) {
      outDir = resolve(cfg.root, cfg.build.outDir);
    },
    generateBundle(_options, bundle) {
      assets = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f));
    },
    closeBundle() {
      const swPath = resolve(outDir, 'sw.js');
      try {
        if (!existsSync(swPath)) throw new Error('构建产物缺少 dist/sw.js（public/sw.js 未被复制）');
        const template = readFileSync(swPath, 'utf8');
        const precache = buildPrecacheList(assets);
        if (precache.length === 0) throw new Error('预缓存清单为空（构建失败）');
        assertPrecacheFiles(precache, (rel) => existsSync(resolve(outDir, rel)));
        const version = createHash('sha256')
          .update(precache.join('|'))
          .update(String(Date.now()))
          .digest('hex')
          .slice(0, 10);
        const rendered = fillSwTemplate(template, { version, precache });
        assertRenderedServiceWorker(rendered, version);
        writeFileSync(swPath, rendered, 'utf8');
        assertRenderedServiceWorker(readFileSync(swPath, 'utf8'), version);
        assertPrecacheFiles(precache, (rel) => existsSync(resolve(outDir, rel)));
      } catch (err) {
        try {
          unlinkSync(swPath);
        } catch {
          /* ignore */
        }
        throw err;
      }
    },
  };
}

export default defineConfig({
  plugins: [vue(), swPrecachePlugin()],
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 8192,
  },
  server: {
    watch: {
      // 忽略项目内的备份目录与编辑器的临时目录，避免百度同步盘锁定文件导致 EBUSY 崩溃
      ignored: ['**/_backup_*/**', '**/.*.tmpdir/**'],
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globals: false,
  },
});
