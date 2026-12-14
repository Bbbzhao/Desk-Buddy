// 数据层：state.json 的读写。
// 写盘用「临时文件 + rename」，中途断电也不会把 state.json 写成半截。
import {
  mkdirSync, readFileSync, writeFileSync, renameSync, existsSync,
  copyFileSync, readdirSync, unlinkSync, statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = join(ROOT, 'data');
export const STATE_PATH = join(DATA_DIR, 'state.json');
export const BACKUP_DIR = join(DATA_DIR, 'backup');

const pad = (n) => String(n).padStart(2, '0');

export function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}
export function addDays(dateStr_, n) {
  const d = parseDate(dateStr_);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}
export function minutesOf(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
export function nowMinutes(d = new Date()) {
  return d.getHours() * 60 + d.getMinutes();
}

export const DEFAULT_SETTINGS = {
  workdays: [1, 2, 3, 4, 5],
  workStart: '09:00',
  workEnd: '18:00',
  lunch: ['12:00', '13:30'],
  reminders: ['10:30', '14:30', '16:30'],
  snoozeMinutes: 15,
  maxSnooze: 3,
  chaseMinutes: 45,
  lastChase: '17:30',
  notify: { enabled: true },
  actionsPerDay: 3,
  setsPerAction: 3,
  repsPerSet: 20,
  skipHolidays: true,
  equipment: 'band8',
  autostart: false,
};

export function defaultState() {
  return {
    version: 2,
    profile: { startDate: dateStr(), xp: 0, bestStreak: 0 },
    settings: structuredClone(DEFAULT_SETTINGS),
    logs: {},   // { '2026-12-04': [{ actionId, wave, reps, at, source }] }
    waves: {},  // { '2026-12-04': { '1': { status, notifiedAt, snoozeUntil, snoozeCount, chases } } }
    badges: [],
    weeklyPlan: null,  // null = 未初始化（首次访问时从 buildWeek 预填）；否则 [weekday][slot] = actionId|null
    customPlan: {},    // { '2026-12-14': { '0': actionId, '2': null } } 仅当天有效，过期自动忽略
  };
}

function ensureDirs() {
  mkdirSync(DATA_DIR, { recursive: true });
  mkdirSync(BACKUP_DIR, { recursive: true });
}

function backupOncePerDay() {
  if (!existsSync(STATE_PATH)) return;
  const target = join(BACKUP_DIR, `state-${dateStr()}.json`);
  if (existsSync(target)) return;
  try { copyFileSync(STATE_PATH, target); } catch { /* 备份失败不影响主流程 */ }
  try {
    const files = readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('state-'))
      .map((f) => ({ f, t: statSync(join(BACKUP_DIR, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const old of files.slice(14)) unlinkSync(join(BACKUP_DIR, old.f));
  } catch { /* 同 */ }
}

export function loadState() {
  ensureDirs();
  if (!existsSync(STATE_PATH)) {
    const s = defaultState();
    saveState(s);
    return s;
  }
  try {
    const raw = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
    const s = { ...defaultState(), ...raw };
    s.profile = { ...defaultState().profile, ...(raw.profile || {}) };
    s.settings = { ...structuredClone(DEFAULT_SETTINGS), ...(raw.settings || {}) };
    s.settings.notify = { ...DEFAULT_SETTINGS.notify, ...((raw.settings || {}).notify || {}) };
    s.logs = raw.logs || {};
    s.waves = raw.waves || {};
    s.badges = raw.badges || [];
    // v1 → v2 兼容：旧 state 没有 weeklyPlan/customPlan，保持 null/{} 让 plan.mjs 首次访问时预填
    s.weeklyPlan = raw.weeklyPlan ?? null;
    s.customPlan = raw.customPlan || {};
    // 清理过期的 customPlan（仅保留今天）
    const today = dateStr();
    for (const k of Object.keys(s.customPlan)) {
      if (k !== today) delete s.customPlan[k];
    }
    return s;
  } catch (err) {
    // 读坏了就从备份恢复，别让用户数据凭空消失
    const files = readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.json')).sort().reverse();
    for (const f of files) {
      try {
        const s = JSON.parse(readFileSync(join(BACKUP_DIR, f), 'utf8'));
        console.warn(`[store] state.json 解析失败，已从 ${f} 恢复`);
        return s;
      } catch { /* 试下一个 */ }
    }
    throw new Error(`state.json 损坏且无可用备份: ${err.message}`);
  }
}

export function saveState(state) {
  ensureDirs();
  backupOncePerDay();
  const tmp = `${STATE_PATH}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  renameSync(tmp, STATE_PATH);
}
