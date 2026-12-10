/**
 * 截图：node scripts/shoot2.mjs today settings log
 * 每个参数是一个标签页 id（today / yuketang / chaoxing / log / settings），逐一启动 → 截图 → 退出。
 * APPDATA 需指向真实的 CourseDesk 配置目录（Windows 下为 %APPDATA%）。
 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const exe = join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron.exe');
const outDir = join(root, 'shots');
await mkdir(outDir, { recursive: true });

const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['today'];
const delay = process.env.SHOT_DELAY ?? '6500';

for (const tab of targets) {
  const out = join(outDir, `${tab}.png`);
  const started = Date.now();
  const child = spawn(exe, ['.'], {
    cwd: root,
    env: { ...process.env, COURSEDESK_TAB: tab, COURSEDESK_SHOT: out, COURSEDESK_SHOT_DELAY: delay },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = '';
  child.stderr.on('data', (d) => (err += String(d)));
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve('timeout');
    }, 45_000);
    child.on('exit', (c) => {
      clearTimeout(timer);
      resolve(c ?? 0);
    });
  });
  console.log(`[${tab}] exit=${code} ${Date.now() - started}ms`);
  if (code !== 0 && err) console.log(err.split('\n').slice(-6).join('\n'));
}
console.log('done →', outDir);
