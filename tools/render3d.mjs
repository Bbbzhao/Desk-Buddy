// 离线烘焙 3D 动作帧：headless Edge + CDP，透明背景，输出 tmp/frames/<id>-<view>-<n>.png
// 用法：node tools/render3d.mjs [id ...]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const EDGE = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));

const ALL_IDS = ['seated-press','seated-row','seated-crunch','seated-fly','straight-pulldown','shoulder-press','lateral-raise','external-rotation','seated-curl','seated-triceps','seated-antirotation','chest-opener','w-pulldown'];
const EX_IDS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ALL_IDS;
const VIEWS = ['front', 'quarter', 'side', 'back'];
const N = 12; // 12 帧一循环，400ms/帧太卡，改成 200ms
const FRAMES = Array.from({ length: N }, (_, i) => +(i / N).toFixed(4));
const W = 300;
const H = 360;
const OUT = resolve('tmp/frames');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const port = 9500 + (process.pid % 300);
const profile = resolve('.tmp-shot-profile3d');
const proc = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--hide-scrollbars',
  `--window-size=${W},${H}`,
  'about:blank',
], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const j = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl;
    } catch { /* not up */ }
    await sleep(250);
  }
  throw new Error('Edge did not start');
}

try {
  const ws = new WebSocket(await wsUrl());
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { r, j } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? j(new Error(m.error.message)) : r(m.result);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((r, j) => {
    const id = ++seq;
    pending.set(id, { r, j });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 2, mobile: false,
  }, sessionId);
  await send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0, g: 0, b: 0, a: 0 },
  }, sessionId);
  await send('Page.navigate', { url: 'http://127.0.0.1:4123/web/proto3d.html?model=xbot&shot=1' }, sessionId);
  await sleep(14000);

  const run = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result?.value;
  };

  await run('window.__nopose = 0; "ok"');
  for (const id of EX_IDS) {
    await run(`window.__ex('${id}'); 'ok'`);
    await sleep(900);
    for (const view of VIEWS) {
      await run(`window.__view('${view}'); 'ok'`);
      await sleep(500);
      for (let i = 0; i < FRAMES.length; i++) {
        await run(`window.__t = ${FRAMES[i]}; 'ok'`);
        await sleep(260);
        const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
        writeFileSync(resolve(OUT, `${id}-${view}-${i}.png`), Buffer.from(data, 'base64'));
      }
      console.log('captured', id, view);
    }
  }
  ws.close();
} finally {
  proc.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
}