// Headless play-through checks: open the town, walk, screenshot, read draw calls.
// Usage: node scripts/shoot.mjs <baseUrl> <outPrefix> [width] [height] [walkPlan]
// walkPlan: comma list of key:ms, e.g. "w:2000,d:1500". Uses only Node built-ins.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [base = 'http://localhost:5199/', out = 'shot', w = '1280', h = '800', plan = '', hash = '#/town'] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, `--window-size=${w},${h}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
  '--mute-audio', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'fr-chrome-'))}`, 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const waits = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable');
const mobile = Number(w) < 600;
await send('Emulation.setDeviceMetricsOverride', { width: Number(w), height: Number(h), deviceScaleFactor: 1, mobile });
await send('Page.navigate', { url: base + hash });
await sleep(4000);
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${out}-${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const stats = async () => evaluate('JSON.stringify({...(window.__townStats||{}), fps: window.__fps})');
const keyCode = { w: 87, a: 65, s: 83, d: 68, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
await evaluate(`(()=>{let n=0,t=performance.now();const f=()=>{n++;const now=performance.now();if(now-t>1000){window.__fps=Math.round(n*1000/(now-t));n=0;t=now}requestAnimationFrame(f)};f()})()`);
await shot('00-start');
console.log('start', await stats());
let step = 1;
for (const part of plan.split(',').filter(Boolean)) {
  const [key, ms] = part.split(':');
  if (key === 'eval') { console.log('eval', await evaluate(decodeURIComponent(ms))); continue; }
  if (key === 'wait') { await sleep(Number(ms)); continue; }
  if (key === 'shot') { await sleep(Number(ms)); const name = String(step++).padStart(2, '0') + '-shot'; await shot(name); console.log(name, await stats()); continue; }
  const code = keyCode[key] ?? 0;
  const k = { key, code: key.startsWith('Arrow') ? key : `Key${key.toUpperCase()}`, windowsVirtualKeyCode: code };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k });
  const end = Date.now() + Number(ms);
  while (Date.now() < end) { await sleep(100); await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, autoRepeat: true }); }
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  await sleep(400);
  const name = String(step++).padStart(2, '0') + '-' + key;
  await shot(name);
  console.log(name, await stats(), await evaluate('document.querySelector(".town__near")?.textContent||""'));
}
const errors = await evaluate('JSON.stringify(window.__errors||[])');
console.log('errors', errors);
ws.close(); chrome.kill();
