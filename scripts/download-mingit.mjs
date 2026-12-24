import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TOOLS = process.env.TOOLS_DIR || 'C:\\Users\\Administrator\\tools';
const DL = join(TOOLS, '_dl');
mkdirSync(DL, { recursive: true });

const name = 'MinGit-2.56.1.2-64-bit.zip';
const url = `https://registry.npmmirror.com/-/binary/git-for-windows/v2.56.1.windows.2/${name}`;
const dest = join(DL, name);

if (existsSync(dest)) {
  console.log('already exists, skip: ' + dest);
} else {
  console.log('downloading ' + name + ' from npmmirror ...');
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buf);
  console.log('saved ' + dest + ' (' + (buf.length / 1024 / 1024).toFixed(1) + ' MB)');
}
console.log('MINGIT_DONE');
