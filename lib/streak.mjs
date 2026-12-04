// 结算：每天的完成度、连续天数、XP、等级、累计数据。
// 达标线（PLAN §7）：2/3 波 = 达标；3/3 = 满勤；1/3 = 半勤（不断不涨）；0 = 断签。
import { addDays, dateStr, parseDate } from './store.mjs';
import { buildDay } from './plan.mjs';

export function dayQuality(state, d) {
  const day = buildDay(state, d);
  if (!day.active) {
    return { kind: 'rest', reps: 0, target: 0, ratio: 0, reason: day.reason, wavesDone: 0, wavesTotal: 0 };
  }
  const { wavesDone, wavesTotal } = day;
  const ratio = day.target.reps ? day.done.reps / day.target.reps : 0;
  let kind = 'none';
  if (wavesTotal > 0) {
    if (wavesDone >= wavesTotal) kind = 'full';
    else if (wavesDone >= wavesTotal - 1) kind = 'qualified';
    else if (wavesDone >= 1) kind = 'half';
  }
  return { kind, reps: day.done.reps, target: day.target.reps, ratio, reason: day.reason, wavesDone, wavesTotal };
}

export function computeStreak(state, today = dateStr()) {
  const start = state.profile?.startDate || today;
  let cursor = today;
  let streak = 0;
  const todayQ = dayQuality(state, today);
  // 今天还一枪没打，不算断签，从昨天开始数
  if (todayQ.kind === 'none') cursor = addDays(today, -1);

  for (let guard = 0; guard < 400; guard += 1) {
    if (parseDate(cursor) < parseDate(start)) break;
    const q = dayQuality(state, cursor);
    if (q.kind === 'rest' || q.kind === 'half') { cursor = addDays(cursor, -1); continue; }
    if (q.kind === 'full' || q.kind === 'qualified') { streak += 1; cursor = addDays(cursor, -1); continue; }
    break;
  }
  return streak;
}

export const LEVEL_STEP = 120;
export function levelOf(xp) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / LEVEL_STEP)) + 1;
  const needNow = (level - 1) ** 2 * LEVEL_STEP;
  const needNext = level ** 2 * LEVEL_STEP;
  return {
    level,
    xp,
    levelStart: needNow,
    levelEnd: needNext,
    progress: Math.min(1, (xp - needNow) / (needNext - needNow)),
    toNext: Math.max(0, needNext - xp),
  };
}

export function xpForSet(entry) {
  if (entry.source === 'makeup' || entry.source === 'late') return 10;
  return 20;
}

export function totals(state) {
  let reps = 0;
  let sets = 0;
  const byGroup = {};
  const byDate = {};
  for (const [d, logs] of Object.entries(state.logs || {})) {
    for (const l of logs) {
      reps += l.reps || 0;
      sets += 1;
      byGroup[l.group || 'other'] = (byGroup[l.group || 'other'] || 0) + (l.reps || 0);
      byDate[d] = (byDate[d] || 0) + (l.reps || 0);
    }
  }
  return {
    reps,
    sets,
    minutes: Math.round(reps / 18),
    byGroup,
    byDate,
    daysActive: Object.keys(byDate).length,
  };
}

const BADGES = [
  { id: 'first-set', name: '第一组', desc: '完成你今天的第一组', icon: '🌱', test: (ctx) => ctx.totals.sets >= 1 },
  { id: 'streak-3', name: '连三天', desc: '连续 3 个工作日达标', icon: '🔥', test: (ctx) => ctx.streak >= 3 },
  { id: 'streak-7', name: '连七天', desc: '连续 7 个工作日达标', icon: '⚡', test: (ctx) => ctx.streak >= 7 },
  { id: 'full-day', name: '满勤一次', desc: '三波全做完', icon: '🎯', test: (ctx) => ctx.fullDays >= 1 },
  { id: 'reps-1000', name: '一千次', desc: '累计完成 1000 次', icon: '💪', test: (ctx) => ctx.totals.reps >= 1000 },
  { id: 'reps-5000', name: '五千次', desc: '累计完成 5000 次', icon: '🏅', test: (ctx) => ctx.totals.reps >= 5000 },
];

export function evaluateBadges(state, today = dateStr()) {
  const t = totals(state);
  let fullDays = 0;
  for (const d of Object.keys(state.logs || {})) {
    if (dayQuality(state, d).kind === 'full') fullDays += 1;
  }
  const streak = computeStreak(state, today);
  const ctx = { totals: t, streak, fullDays };
  const owned = new Set((state.badges || []).map((b) => b.id));
  const earned = [];
  for (const b of BADGES) {
    if (!owned.has(b.id) && b.test(ctx)) {
      const rec = { id: b.id, name: b.name, desc: b.desc, icon: b.icon, at: new Date().toISOString() };
      state.badges.push(rec);
      earned.push(rec);
    }
  }
  return earned;
}

export function badgeCatalog(state) {
  const owned = new Set((state.badges || []).map((b) => b.id));
  return BADGES.map((b) => ({ id: b.id, name: b.name, desc: b.desc, icon: b.icon, owned: owned.has(b.id) }));
}

/** 最近 N 天的肌群分布 */
export function groupHeat(state, days = 30, today = dateStr()) {
  const from = addDays(today, -(days - 1));
  const out = {};
  for (const [d, logs] of Object.entries(state.logs || {})) {
    if (d < from) continue;
    for (const l of logs) out[l.group || 'other'] = (out[l.group || 'other'] || 0) + (l.reps || 0);
  }
  return out;
}
