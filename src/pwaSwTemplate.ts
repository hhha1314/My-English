export const SW_VERSION_TOKEN = '__ME_SW_VERSION__';
export const SW_PRECACHE_TOKEN = '__ME_SW_PRECACHE__';

export interface SwBuildOptions {
  version: string;
  precache: string[];
}

export function buildPrecacheList(assetFiles: string[]): string[] {
  const base = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
  const assets = assetFiles.filter((f) => /\.(js|css)$/.test(f)).map((f) => './' + f.replace(/^\/+/, ''));
  return [...base, ...assets];
}

export function precacheFileOf(url: string): string {
  if (url === './' || url === './index.html' || url === 'index.html') return 'index.html';
  return url.replace(/^\.\//, '');
}

export function assertPrecacheFiles(precache: string[], exists: (relPath: string) => boolean): void {
  const missing = precache.filter((u) => !exists(precacheFileOf(u)));
  if (missing.length > 0) {
    throw new Error('预缓存清单缺失文件（构建失败）：' + missing.join('、'));
  }
}

export function assertRenderedServiceWorker(swText: string, version: string): void {
  if (swText.includes(SW_VERSION_TOKEN) || swText.includes(SW_PRECACHE_TOKEN)) {
    throw new Error('dist/sw.js 仍残留未替换占位符（构建失败）');
  }
  if (!swText.includes('const VERSION = ' + JSON.stringify(version) + ';')) {
    throw new Error('dist/sw.js 未写入版本号（构建失败）');
  }
}

export function fillSwTemplate(template: string, opts: SwBuildOptions): string {
  if (!template.includes(SW_VERSION_TOKEN) || !template.includes(SW_PRECACHE_TOKEN)) {
    throw new Error('sw.js 模板缺少版本/预缓存占位符');
  }
  return template
    .split(SW_VERSION_TOKEN)
    .join(JSON.stringify(opts.version))
    .split(SW_PRECACHE_TOKEN)
    .join(JSON.stringify(opts.precache, null, 2));
}
