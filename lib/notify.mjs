// 提醒落地的唯一出口：调 PowerShell 画一张右下角卡片。
// 为什么不用 Windows 原生 toast：这台机器上 CreateToastNotifier 会抛
// 0x80073D54（no package identity），注册表也被策略挡住，所以走自绘。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, ROOT } from './store.mjs';

const SCRIPT = join(ROOT, 'scripts', 'notify-card.ps1');
const TMP = join(DATA_DIR, 'tmp');

let seq = 0;

export function showCard(card) {
  mkdirSync(TMP, { recursive: true });
  const file = join(TMP, `card-${Date.now()}-${seq += 1}.json`);
  const payload = {
    icon: card.icon || '🏃',
    kicker: card.kicker || '久坐搭子',
    title: card.title || '该动一下了',
    body: card.body || '',
    timeout: card.timeout ?? 120,
    primary: card.primary || null,
    secondary: card.secondary || null,
  };
  writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Payload', file],
    // 不要 detached：在这台机器上 detached+windowsHide 的子进程会立刻以 0 退出、
    // 什么都不做（连一行日志都写不出来）。stdio:'ignore' 足够，unref 也不会拖住服务。
    { stdio: 'ignore', windowsHide: true },
  );
  child.on('error', (err) => console.error('[notify] 起不来:', err.message));
  child.unref();
  return file;
}
