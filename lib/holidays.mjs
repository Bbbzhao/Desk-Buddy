// 节假日 / 调休判定。
// off   = 放假（哪怕是周一到周五）
// work  = 补班（哪怕是周六周日）
// 其余日子按 settings.workdays 判断。
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, ROOT, parseDate } from './store.mjs';

const DEFAULT_FILE = join(ROOT, 'assets', 'holidays.default.json');
const FILE = join(DATA_DIR, 'holidays.json');

let cache = null;

function seed() {
  mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(FILE)) copyFileSync(DEFAULT_FILE, FILE);
}

export function loadHolidays(force = false) {
  if (cache && !force) return cache;
  seed();
  try {
    const raw = JSON.parse(readFileSync(FILE, 'utf8'));
    cache = {
      note: raw.note || '',
      estimatedYears: raw.estimatedYears || [],
      off: new Set(raw.off || []),
      work: new Set(raw.work || []),
    };
  } catch {
    cache = { note: '', estimatedYears: [], off: new Set(), work: new Set() };
  }
  return cache;
}

export function saveHolidays({ off, work, note }) {
  const h = loadHolidays();
  const data = {
    note: note ?? h.note,
    estimatedYears: h.estimatedYears,
    off: [...new Set(off ?? [...h.off])].sort(),
    work: [...new Set(work ?? [...h.work])].sort(),
  };
  writeFileSync(FILE, JSON.stringify(data, null, 2), 'utf8');
  cache = null;
  return loadHolidays(true);
}

export function toggleDay(dateStr, kind) {
  const h = loadHolidays();
  const off = new Set(h.off);
  const work = new Set(h.work);
  if (kind === 'off') {
    if (off.has(dateStr)) off.delete(dateStr);
    else { off.add(dateStr); work.delete(dateStr); }
  } else if (kind === 'work') {
    if (work.has(dateStr)) work.delete(dateStr);
    else { work.add(dateStr); off.delete(dateStr); }
  }
  return saveHolidays({ off, work });
}

/** 今天到底上不上班 */
export function isWorkday(dateStr, settings) {
  const h = loadHolidays();
  if (h.work.has(dateStr)) return { work: true, reason: 'makeup' };
  if (h.off.has(dateStr)) return { work: false, reason: 'holiday' };
  const dow = parseDate(dateStr).getDay();
  if (!settings.workdays.includes(dow)) return { work: false, reason: 'weekend' };
  return { work: true, reason: 'workday' };
}

export function isEstimated(dateStr) {
  const h = loadHolidays();
  return h.estimatedYears.includes(dateStr.slice(0, 4));
}

export function holidayList() {
  const h = loadHolidays();
  return {
    note: h.note,
    estimatedYears: h.estimatedYears,
    off: [...h.off].sort(),
    work: [...h.work].sort(),
  };
}

export function seedIfMissing() {
  seed();
}
