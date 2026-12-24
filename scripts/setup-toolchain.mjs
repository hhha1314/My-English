import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TOOLS = process.env.TOOLS_DIR || 'C:\\Users\\Administrator\\tools';
const DL = join(TOOLS, '_dl');
mkdirSync(DL, { recursive: true });

async function resolveNodeLTS() {
  const res = await fetch('https://nodejs.org/dist/index.json');
  if (!res.ok) throw new Error('nodejs index HTTP ' + res.status);
  const list = await res.json();
  const lts = list.filter((v) => v.lts);
  const sortVer = (s) => s.slice(1).split('.').map(Number);
  lts.sort((a, b) => {
    const [am, an, ap] = sortVer(a.version);
    const [bm, bn, bp] = sortVer(b.version);
    return bm - am || bn - an || bp - ap;
  });
  return lts[0].version;
}

async function resolveMinGit() {
  const res = await fetch('https://api.github.com/repos/git-for-windows/git/releases/latest', {
    headers: { 'User-Agent': 'myenglish-toolchain-setup', Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error('github api HTTP ' + res.status);
  const rel = await res.json();
  const asset = rel.assets.find((a) => /^MinGit-.*-64-bit\.zip$/.test(a.name));
  if (!asset) throw new Error('MinGit asset not found in release');
  return { url: asset.browser_download_url, name: asset.name };
}

async function download(url, dest, label) {
  console.log('downloading ' + label + ' ...');
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error('download HTTP ' + res.status + ' ' + url);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buf);
  console.log('saved ' + dest + ' (' + (buf.length / 1024 / 1024).toFixed(1) + ' MB)');
}

const nodeV = await resolveNodeLTS();
console.log('NODE_VERSION=' + nodeV);
const nodeZip = join(DL, `node-${nodeV}-win-x64.zip`);
if (!existsSync(nodeZip)) {
  await download(`https://nodejs.org/dist/${nodeV}/node-${nodeV}-win-x64.zip`, nodeZip, 'node');
} else {
  console.log('node zip already exists, skip');
}

const mg = await resolveMinGit();
console.log('GIT_NAME=' + mg.name);
const gitZip = join(DL, mg.name);
if (!existsSync(gitZip)) {
  await download(mg.url, gitZip, 'mingit');
} else {
  console.log('git zip already exists, skip');
}

console.log('DOWNLOAD_DONE');
