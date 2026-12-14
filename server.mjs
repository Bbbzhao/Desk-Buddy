// 久坐搭子 · 本机服务
// 职责：静态页面 + json api + 计时器（到点弹卡片）+ state.json 落盘。
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

import { ROOT, dateStr, loadState, minutesOf, nowMinutes, saveState } from './lib/store.mjs';
import { ACTIONS, ACTION_MAP, buildDay, buildWeek, initWeeklyPlan, presetWeekPlan } from './lib/plan.mjs';
import {
  badgeCatalog, computeStreak, evaluateBadges, groupHeat, levelOf, totals, xpForSet,
} from './lib/streak.mjs';
import { holidayList, isWorkday, seedIfMissing, toggleDay } from './lib/holidays.mjs';
import { quoteFor } from './lib/quotes.mjs';
import { showCard } from './lib/notify.mjs';

const PORT = Number(process.env.PORT || 4123);
const HOST = '127.0.0.1';
const BASE = `http://${HOST}:${PORT}`;

seedIfMissing();
let state = loadState();

// 页面每 3 秒轮询一次，后端只在数据真的变了之后才变 quote，避免刷新一下就换一句话
const quoteCache = { key: '', text: '' };
const sseClients = new Set();

function broadcast() {
  for (const res of sseClients) {
    try { res.write('event: update\ndata: {}\n\n'); } catch { /* 客户端已断 */ }
  }
}

function commit() {
  saveState(state);
  broadcast();
}

// ---------------------------------------------------------------- 状态快照

function waveRecord(date, index) {
  state.waves[date] ||= {};
  state.waves[date][String(index)] ||= { status: 'pending', notifiedAt: null, snoozeCount: 0, chases: 0 };
  return state.waves[date][String(index)];
}

function inLunch(nm, s) {
  if (!s.lunch) return false;
  return nm >= minutesOf(s.lunch[0]) && nm < minutesOf(s.lunch[1]);
}


// ---------------------------------------------------------------- 自定义编排 / 月历

/** GET /api/weekplan → { plan: [[actionId|null, ...], ...] (7×N), actionsPerDay } */
function handleGetWeekPlan() {
  if (!state.weeklyPlan) {
    state.weeklyPlan = initWeeklyPlan(state);
    commit();
  }
  return { status: 200, body: { ok: true, plan: state.weeklyPlan, actionsPerDay: state.settings.actionsPerDay } };
}

/** POST /api/weekplan  body { weekday: 0..6, slot: 0..N-1, actionId: string|null } */
function handleSetWeekPlan(body) {
  const wd = Number(body.weekday);
  const slot = Number(body.slot);
  const actionId = body.actionId == null ? null : String(body.actionId);
  const n = state.settings.actionsPerDay;
  if (!(wd >= 0 && wd < 7)) return { status: 400, body: { error: 'bad weekday' } };
  if (!(slot >= 0 && slot < n)) return { status: 400, body: { error: 'bad slot' } };
  if (actionId != null && !ACTION_MAP[actionId]) return { status: 400, body: { error: 'unknown action' } };
  if (!state.weeklyPlan) state.weeklyPlan = initWeeklyPlan(state);
  state.weeklyPlan[wd][slot] = actionId;
  commit();
  return { status: 200, body: { ok: true } };
}

/** POST /api/dayoverride  body { date: 'YYYY-MM-DD', slot: 0..N-1, actionId: string|null } */
function handleDayOverride(body) {
  const today = dateStr();
  const d = String(body.date || '');
  const slot = Number(body.slot);
  const actionId = body.actionId == null ? null : String(body.actionId);
  const n = state.settings.actionsPerDay;
  if (d !== today) return { status: 400, body: { error: '只能改今天的安排' } };
  if (!(slot >= 0 && slot < n)) return { status: 400, body: { error: 'bad slot' } };
  if (actionId != null && !ACTION_MAP[actionId]) return { status: 400, body: { error: 'unknown action' } };
  state.customPlan ||= {};
  state.customPlan[today] ||= {};
  if (actionId == null) {
    delete state.customPlan[today][String(slot)];
    if (Object.keys(state.customPlan[today]).length === 0) delete state.customPlan[today];
  } else {
    state.customPlan[today][String(slot)] = actionId;
  }
  commit();
  return { status: 200, body: { ok: true } };
}

/** POST /api/weekplan/preset  body { id: 'fullbody'|'upper'|'pushpull' } */
function handlePreset(body) {
  const plan = presetWeekPlan(String(body.id || ''), state.settings);
  if (!plan) return { status: 400, body: { error: 'unknown preset' } };
  state.weeklyPlan = plan;
  commit();
  return { status: 200, body: { ok: true, plan } };
}

// 一个月的日历：每天练没练、练到几成
function monthCalendar(month) {
  const m = /^(\d{4})-(\d{2})$/.exec(month || '');
  if (!m) return { ok: false, error: 'bad month' };
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const days = new Date(y, mo, 0).getDate();
  const today = dateStr();
  const first = state.profile?.startDate || Object.keys(state.logs || {}).sort()[0] || today;
  const out = [];
  let trained = 0;
  let reps = 0;
  let full = 0;
  let rest = 0;

  for (let i = 1; i <= days; i += 1) {
    const ds = `${month}-${String(i).padStart(2, '0')}`;
    const wk = (new Date(y, mo - 1, i).getDay() + 6) % 7; // 0 = 周一
    let status = 'future';
    let d = null;

    if (ds === today) {
      d = buildDay(state, ds);
      status = d.active ? 'today' : 'rest';
    } else if (ds < today) {
      if (ds < first) status = 'before';
      else {
        d = buildDay(state, ds, new Date(`${ds}T12:00:00`));
        if (!d.active) { status = 'rest'; rest += 1; }
        else if (d.wavesTotal && d.wavesDone >= d.wavesTotal) status = 'full';
        else if (d.wavesTotal && d.wavesDone >= d.wavesTotal - 1) status = 'qualified';
        else if (d.wavesDone >= 1) status = 'half';
        else status = 'miss';
      }
    }

    if (d) {
      if (d.done.reps > 0) trained += 1;
      if (status === 'full') full += 1;
      reps += d.done.reps;
    }

    out.push({
      date: ds,
      day: i,
      wk,
      status,
      reps: d ? d.done.reps : 0,
      target: d ? d.target.reps : 0,
      wavesDone: d ? d.wavesDone : 0,
      wavesTotal: d ? d.wavesTotal : 0,
    });
  }

  return { ok: true, month, today, days: out, summary: { trained, reps, full, rest } };
}

function snapshot(now = new Date()) {
  const today = dateStr(now);
  const s = state.settings;
  const day = buildDay(state, today, now);
  const nm = nowMinutes(now);
  const streak = computeStreak(state, today);
  const best = Math.max(streak, state.profile.bestStreak || 0);
  const t = totals(state);
  const qKey = `${today}|${day.done.reps}|${day.wavesDone}`;
  if (quoteCache.key !== qKey) {
    quoteCache.key = qKey;
    const lastWave = day.waves[day.waves.length - 1];
    const phase = !day.active
      ? 'rest'
      : day.done.reps >= day.target.reps
        ? 'done'
        : day.wavesDone > 0
          ? 'half'
          : lastWave && nm > lastWave.minutes + 60
            ? 'missed'
            : 'idle';
    quoteCache.text = quoteFor({
      phase,
      done: day.done.reps,
      total: day.target.reps,
      streak,
      isLunch: inLunch(nm, s),
    });
  }

  const lunchNow = inLunch(nm, s);
  const afterWork = nm >= minutesOf(s.workEnd);

  return {
    now: now.toISOString(),
    today,
    day,
    week: buildWeek(state, today),
    profile: {
      xp: state.profile.xp,
      level: levelOf(state.profile.xp),
      streak,
      bestStreak: best,
      startDate: state.profile.startDate,
    },
    totals: t,
    heat: groupHeat(state, 30, today),
    badges: badgeCatalog(state),
    quote: quoteCache.text,
    settings: s,
    holidays: holidayList(),
    workday: isWorkday(today, s),
    inLunch: lunchNow,
    afterWork,
    actions: ACTIONS,
    port: PORT,
  };
}

// ---------------------------------------------------------------- 打卡

function logSet({ actionId, wave, date, source }) {
  const action = ACTION_MAP[actionId];
  if (!action) throw new Error(`未知动作 ${actionId}`);
  const day = buildDay(state, date);
  const planAction = day.actions.find((a) => a.id === actionId);
  if (!planAction) throw new Error(`${date} 的计划里没有 ${action.name}`);
  const already = dayLogsCount(date, actionId);
  if (already >= state.settings.setsPerAction) return { skipped: true };

  const entry = {
    actionId,
    group: action.group,
    wave: wave || Math.min(already + 1, state.settings.reminders.length),
    reps: planAction.reps,
    at: new Date().toISOString(),
    source: source || 'manual',
  };
  state.logs[date] ||= [];
  state.logs[date].push(entry);
  state.profile.xp += xpForSet(entry);

  const after = buildDay(state, date);
  if (after.wavesDone >= after.wavesTotal && after.wavesTotal > 0) {
    for (let i = 1; i <= after.wavesTotal; i += 1) waveRecord(date, i).status = 'done';
  }
  return { entry, day: after };
}

function dayLogsCount(date, actionId) {
  return (state.logs[date] || []).filter((l) => l.actionId === actionId).length;
}

function handleCheckin(params) {
  const today = dateStr();
  const actionId = params.actionId;
  if (!ACTION_MAP[actionId]) return { status: 400, body: { error: 'unknown action' } };

  const source = params.source === 'makeup' ? 'makeup' : (params.source || 'manual');
  const res = logSet({ actionId, wave: Number(params.wave) || 0, date: today, source });
  const earned = evaluateBadges(state, today);
  const streak = computeStreak(state, today);
  if (streak > state.profile.bestStreak) state.profile.bestStreak = streak;
  commit();
  return { status: 200, body: { ok: true, earned, skipped: res.skipped || false } };
}

function handleWaveDone(params) {
  const today = dateStr();
  const wave = Number(params.wave) || 1;
  const day = buildDay(state, today);
  const created = [];
  for (const a of day.actions) {
    while (dayLogsCount(today, a.id) < wave) {
      const r = logSet({ actionId: a.id, wave, date: today, source: 'manual' });
      if (r.skipped) break;
      created.push(a.id);
    }
  }
  waveRecord(today, wave).status = 'done';
  const earned = evaluateBadges(state, today);
  const streak = computeStreak(state, today);
  if (streak > state.profile.bestStreak) state.profile.bestStreak = streak;
  commit();
  return { status: 200, body: { ok: true, created: created.length, earned } };
}

function handleWaveSnooze(params) {
  const today = dateStr();
  const w = Number(params.wave) || 1;
  const s = state.settings;
  const rec = waveRecord(today, w);
  rec.snoozeCount = (rec.snoozeCount || 0) + 1;
  rec.snoozeUntil = Date.now() + s.snoozeMinutes * 60000;
  rec.status = 'snoozed';
  commit();
  return { status: 200, body: { ok: true, until: rec.snoozeUntil, count: rec.snoozeCount } };
}

function handleWaveSkip(params) {
  const today = dateStr();
  const w = Number(params.wave) || 1;
  const rec = waveRecord(today, w);
  rec.status = 'skipped';
  rec.skippedAt = new Date().toISOString();
  commit();
  return { status: 200, body: { ok: true } };
}

function handleWaveUndone(params) {
  const today = dateStr();
  const w = Number(params.wave) || 1;
  const before = (state.logs[today] || []).length;
  state.logs[today] = (state.logs[today] || []).filter((l) => l.wave !== w);
  const removed = before - state.logs[today].length;
  const rec = waveRecord(today, w);
  rec.status = 'pending';
  rec.notifiedAt = null;
  rec.snoozeUntil = null;
  commit();
  return { status: 200, body: { ok: true, removed } };
}

function handleUndoLast(params) {
  const today = dateStr();
  const list = state.logs[today] || [];
  if (!list.length) return { status: 200, body: { ok: true, removed: 0 } };
  const idx = params.actionId ? list.map((l) => l.actionId).lastIndexOf(params.actionId) : list.length - 1;
  if (idx < 0) return { status: 200, body: { ok: true, removed: 0 } };
  const [gone] = list.splice(idx, 1);
  state.profile.xp = Math.max(0, state.profile.xp - xpForSet(gone));
  commit();
  return { status: 200, body: { ok: true, removed: 1, actionId: gone.actionId } };
}

function handleSettings(body) {
  const allowed = [
    'workdays', 'workStart', 'workEnd', 'lunch', 'reminders', 'snoozeMinutes',
    'maxSnooze', 'chaseMinutes', 'lastChase', 'actionsPerDay', 'setsPerAction',
    'repsPerSet', 'skipHolidays', 'equipment',
  ];
  for (const k of allowed) if (k in body) state.settings[k] = body[k];
  if (body.notify) state.settings.notify = { ...state.settings.notify, ...body.notify };
  commit();
  return { status: 200, body: { ok: true, settings: state.settings } };
}

function handleTestNotify() {
  const today = dateStr();
  const day = buildDay(state, today);
  const names = day.actions.map((a) => a.name).join(' / ') || '坐姿推胸';
  const reps = day.actions[0]?.reps || 20;
  showCard({
    icon: '🏃',
    kicker: `试一下 · ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
    title: '提醒长这样',
    body: `${names} · 每样 ${reps} 个。点右边按钮就能直接打卡。`,
    primary: { label: '明白了', url: `${BASE}/api/ping` },
    secondary: { label: '关掉', url: `${BASE}/api/ping` },
    timeout: 60,
  });
  return { status: 200, body: { ok: true } };
}

// ---------------------------------------------------------------- 定时提醒

let lastBootCheck = false;

function scheduleTick() {
  const now = new Date();
  const today = dateStr(now);
  const s = state.settings;
  const day = buildDay(state, today, now);
  if (!day.active) return;
  if (!s.notify?.enabled) return;

  const nm = nowMinutes(now);
  if (nm < minutesOf(s.workStart)) return;
  if (nm > minutesOf(s.lastChase)) return;
  if (inLunch(nm, s)) return;

  // 冷启动宽限：程序是下午才打开的话，别把上午那一波补弹出来
  if (!lastBootCheck) {
    lastBootCheck = true;
    for (const w of day.waves) {
      const rec = waveRecord(today, w.index);
      if (!rec.notifiedAt && nm - w.minutes > 90 && w.index > day.wavesDone) {
        rec.status = 'missed';
      }
    }
    commit();
  }

  for (const w of day.waves) {
    if (w.index <= day.wavesDone) continue;
    const rec = waveRecord(today, w.index);
    if (rec.status === 'done' || rec.status === 'skipped' || rec.status === 'missed') continue;
    if (rec.snoozeUntil && Date.now() < rec.snoozeUntil) continue;
    if (nm < w.minutes) continue;

    const sinceNotify = rec.notifiedAt ? Date.now() - rec.notifiedAt : Infinity;
    const overdueSnooze = rec.snoozeUntil && Date.now() >= rec.snoozeUntil;
    const canChase = rec.notifiedAt
      && (rec.chases || 0) < s.maxSnooze
      && nm <= minutesOf(s.lastChase)
      && sinceNotify >= s.chaseMinutes * 60000;

    if (!rec.notifiedAt || overdueSnooze || canChase) {
      notifyWave(today, w, day);
      return; // 一次只弹一张，别叠三张在右下角
    }
  }
}

function notifyWave(today, w, day) {
  const s = state.settings;
  const rec = waveRecord(today, w.index);
  const names = day.actions.map((a) => a.name).join(' / ');
  const reps = day.actions[0]?.reps || s.repsPerSet;
  const doneCount = day.wavesDone;

  showCard({
    icon: '🏃',
    kicker: `第 ${w.index} 波 · ${w.time} · 今天 ${doneCount}/${day.wavesTotal}`,
    title: rec.notifiedAt ? '还差这一波' : '该动一下了',
    body: `${names} · 每样 ${reps} 个，大概 ${Math.max(2, Math.round(w.reps / 18))} 分钟。`,
    primary: { label: '这波做完了', url: `${BASE}/api/wave/done?wave=${w.index}` },
    secondary: { label: `${s.snoozeMinutes} 分钟后`, url: `${BASE}/api/wave/snooze?wave=${w.index}` },
    timeout: 150,
  });

  if (rec.notifiedAt) rec.chases = (rec.chases || 0) + 1; // 追击次数
  rec.notifiedAt = Date.now();
  rec.snoozeUntil = 0;
  rec.status = 'reminded';
  commit();
  console.log(`[notify] ${today} 第 ${w.index} 波 ${w.time}`);
}

// ---------------------------------------------------------------- HTTP

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function serveStatic(res, urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, clean);
  if (urlPath === '/' || clean === '\\' || clean === '/') file = join(ROOT, 'web', 'index.html');
  if (!existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return;
  }
  const ext = extname(file).toLowerCase();
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(readFileSync(file));
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const path = url.pathname;
  const q = Object.fromEntries(url.searchParams);

  try {
    if (path === '/api/events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      res.write('event: hello\ndata: {}\n\n');
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (path === '/api/state') return sendJson(res, 200, snapshot());
    if (path === '/api/calendar') return sendJson(res, 200, monthCalendar(q.month));
    if (path === '/api/ping') return sendJson(res, 200, { ok: true, at: new Date().toISOString() });

    if (path === '/api/checkin') return sendJson(res, ...Object.values(handleCheckin(q)));
    if (path === '/api/wave/done') return sendJson(res, ...Object.values(handleWaveDone(q)));
    if (path === '/api/wave/snooze') return sendJson(res, ...Object.values(handleWaveSnooze(q)));
    if (path === '/api/wave/skip') return sendJson(res, ...Object.values(handleWaveSkip(q)));
    if (path === '/api/wave/undo') return sendJson(res, ...Object.values(handleWaveUndone(q)));
    if (path === '/api/undo') return sendJson(res, ...Object.values(handleUndoLast(q)));
    if (path === '/api/notify/test') return sendJson(res, ...Object.values(handleTestNotify()));

    if (path === '/api/settings' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, ...Object.values(handleSettings(body)));
    }

    if (path === '/api/weekplan' && req.method === 'GET') {
      return sendJson(res, ...Object.values(handleGetWeekPlan()));
    }

    if (path === '/api/weekplan' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, ...Object.values(handleSetWeekPlan(body)));
    }

    if (path === '/api/dayoverride' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, ...Object.values(handleDayOverride(body)));
    }

    if (path === '/api/weekplan/preset' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, ...Object.values(handlePreset(body)));
    }

    if (path === '/api/holidays/toggle' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.date) toggleDay(body.date, body.kind === 'work' ? 'work' : 'off');
      return sendJson(res, 200, { ok: true, holidays: holidayList() });
    }

    if (path === '/api/open-window') {
      const { spawn } = await import('node:child_process');
      const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
      if (edge) {
        spawn(edge, [`--app=${BASE}`, '--window-size=560,900', '--no-first-run'], {
          detached: true, stdio: 'ignore',
        }).unref();
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 200, { ok: false, reason: 'no edge' });
    }

    if (path === '/api/export') {
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="desk-buddy-${dateStr()}.json"`,
      });
      return res.end(JSON.stringify(state, null, 2));
    }

    if (path === '/api/quit') {
      sendJson(res, 200, { ok: true });
      // 先把窗口服务关掉再退出进程，不然 Edge 里会留一张「连不上」的报错页
      setTimeout(async () => {
        try {
          const { execFileSync } = await import('node:child_process');
          execFileSync('powershell.exe', ['-NoProfile', '-Command',
            "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*DeskBuddy*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }",
          ], { stdio: 'ignore', timeout: 4000 });
        } catch { /* 窗口已经关了 */ }
        process.exit(0);
      }, 400);
      return;
    }

    if (path === '/api/autostart' && req.method === 'POST') {
      const body = await readBody(req);
      const on = !!body.enabled;
      const { execFileSync } = await import('node:child_process');
      const lnk = join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Desk Buddy.lnk');
      try {
        if (on) {
          // Same entry point as the desktop shortcut: powershell.exe + launch.ps1.
          // A signed host keeps SmartScreen out of the way (see README).
          const psHost = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
          const launch = join(ROOT, 'scripts', 'launch.ps1');
          const q = (v) => String(v).replace(/'/g, "''");
          // The icon cannot be read from the project folder: that tree carries a
          // Low Mandatory Level label and the shell refuses icons from it, which
          // shows up as the white-page shortcut icon. Keep a copy under
          // %LOCALAPPDATA%\DeskBuddy (the same place the Edge profile lives) and
          // point the shortcut at that copy.
          const { copyFileSync, mkdirSync } = await import('node:fs');
          const iconDir = join(process.env.LOCALAPPDATA, 'DeskBuddy');
          mkdirSync(iconDir, { recursive: true });
          copyFileSync(join(ROOT, 'assets', 'icon-app.ico'), join(iconDir, 'icon-app.ico'));
          const ps = [
            "$ws = New-Object -ComObject WScript.Shell",
            `$l = $ws.CreateShortcut('${q(lnk)}')`,
            `$l.TargetPath = '${q(psHost)}'`,
            `$l.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${q(launch)}"'`,
            `$l.WorkingDirectory = '${q(ROOT)}'`,
            // Path only: appending ",0" stores a literal "icon-app.ico,0" path
            // and the shell falls back to the blank-page icon.
            `$l.IconLocation = '${q(join(iconDir, 'icon-app.ico'))}'`,
            "$l.WindowStyle = 7",
            '$l.Description = "久坐搭子"',
            '$l.Save()',
          ].join('; ');
          execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', timeout: 8000 });
        } else if (existsSync(lnk)) {
          const { unlinkSync } = await import('node:fs');
          unlinkSync(lnk);
        }
        state.settings.autostart = existsSync(lnk);
        saveState(state);
        return sendJson(res, 200, { ok: true, autostart: state.settings.autostart });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    return serveStatic(res, path === '/' ? '/' : path);
  } catch (err) {
    console.error('[api]', path, err.message);
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  const day = buildDay(state, dateStr());
  console.log(`久坐搭子已启动 ${BASE}`);
  console.log(day.active
    ? `今天：${day.actions.map((a) => a.name).join(' / ')} · ${day.waves.map((w) => w.time).join(' / ')}`
    : `今天休息（${day.reason}）`);
});

setInterval(scheduleTick, 20000);
setTimeout(scheduleTick, 2500);

process.on('SIGINT', () => { saveState(state); process.exit(0); });
process.on('SIGTERM', () => { saveState(state); process.exit(0); });
