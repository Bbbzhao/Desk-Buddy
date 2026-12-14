// 排课：给定一天，算出「做哪几个动作、几点提醒、做到什么程度」。
// 规则来自 PLAN.md §6：每天 N 个动作（settings.actionsPerDay），每个 3 组，分 3 波，每波每个动作 1 组。
// v2 自定义编排：weeklyPlan[weekday][slot] 存周模板，customPlan[date][slot] 存当天临时覆盖。
import { ACTIONS, ACTION_MAP } from './actions.mjs';
import { isWorkday } from './holidays.mjs';
import { addDays, dateStr as toDateStr, minutesOf, nowMinutes, parseDate } from './store.mjs';

const GROUP_ORDER = ['chest', 'back', 'shoulder', 'core', 'arm', 'mobility'];
const DAY0 = '2026-01-05'; // 一个周一，用来做轮转基准

export function poolFor(settings) {
  return ACTIONS.filter((a) => !a.equipment || a.equipment === settings.equipment);
}

/** 这天练哪几个动作（不带任何进度信息）—— 系统默认推荐 */
export function pickActions(dateStr, settings) {
  const pool = poolFor(settings);
  const groups = GROUP_ORDER.filter((g) => pool.some((a) => a.group === g));
  const dayNo = Math.round((parseDate(dateStr) - parseDate(DAY0)) / 86400000);
  const picked = [];
  for (let i = 0; i < groups.length && picked.length < settings.actionsPerDay; i += 1) {
    const g = groups[(((dayNo + i) % groups.length) + groups.length) % groups.length];
    const inGroup = pool.filter((a) => a.group === g);
    picked.push(inGroup[dayNo % inGroup.length]);
  }
  return picked;
}

/**
 * 解析某天的实际动作列表（优先级：customPlan[today] > weeklyPlan[weekday] > pickActions）。
 * 返回 actionId[]，长度 = settings.actionsPerDay；空槽位用 null 占位。
 */
export function resolveDayPlan(state, dateStr) {
  const s = state.settings;
  const n = s.actionsPerDay;
  const today = toDateStr();

  // 1. customPlan 仅当天有效
  if (dateStr === today && state.customPlan?.[dateStr]) {
    const ov = state.customPlan[dateStr];
    const ids = [];
    for (let i = 0; i < n; i++) ids.push(ov[String(i)] ?? null);
    // 如果有任何非 null 槽位，就用这份覆盖
    if (ids.some((x) => x != null)) return ids;
  }

  // 2. weeklyPlan
  if (state.weeklyPlan) {
    const wd = (parseDate(dateStr).getDay() + 6) % 7; // 周一=0
    const row = state.weeklyPlan[wd];
    if (row) {
      const ids = [];
      for (let i = 0; i < n; i++) ids.push(row[i] ?? null);
      if (ids.some((x) => x != null)) return ids;
    }
  }

  // 3. fallback 系统推荐
  return pickActions(dateStr, s).map((a) => a.id);
}

/** 首次初始化 weeklyPlan：把当前 buildWeek 的 7 天推荐写进去 */
export function initWeeklyPlan(state) {
  const s = state.settings;
  const today = toDateStr();
  const base = parseDate(today);
  const dow = (base.getDay() + 6) % 7;
  const monday = addDays(today, -dow);
  const plan = [];
  for (let wd = 0; wd < 7; wd++) {
    const d = addDays(monday, wd);
    const picked = pickActions(d, s);
    const row = [];
    for (let i = 0; i < s.actionsPerDay; i++) row.push(picked[i]?.id ?? null);
    plan.push(row);
  }
  return plan;
}

/** 预设模板：返回 7×N 的 actionId[][] */
export function presetWeekPlan(presetId, settings) {
  const pool = poolFor(settings);
  const n = settings.actionsPerDay;
  const byGroup = (g) => pool.filter((a) => a.group === g);

  const fill = (pattern) => {
    // pattern: string[7]，每个字符是 group 缩写或 '-' 表示休息
    const rows = [];
    for (let wd = 0; wd < 7; wd++) {
      const g = pattern[wd];
      if (g === '-') {
        rows.push(Array(n).fill(null));
      } else {
        const candidates = byGroup(g);
        const row = [];
        for (let i = 0; i < n; i++) row.push(candidates[i % candidates.length]?.id ?? null);
        rows.push(row);
      }
    }
    return rows;
  };

  // 混合模板：从多个 group 里轮流挑
  const fillMixed = (groupsCycle) => {
    const rows = [];
    for (let wd = 0; wd < 7; wd++) {
      const row = [];
      for (let i = 0; i < n; i++) {
        const g = groupsCycle[(wd * n + i) % groupsCycle.length];
        const candidates = byGroup(g);
        row.push(candidates[(wd + i) % candidates.length]?.id ?? null);
      }
      rows.push(row);
    }
    return rows;
  };

  switch (presetId) {
    case 'fullbody':
      // 全身循环：胸/背/肩/核心/臂/活动度 轮转，周日休息
      return fillMixed(['chest', 'back', 'shoulder', 'core', 'arm', 'mobility']);
    case 'upper':
      // 上肢为主：胸/背/肩 交替，周末休息
      return fill(['chest', 'back', 'shoulder', 'chest', 'back', '-', '-']);
    case 'pushpull':
      // 推拉交替：推(胸+肩)/拉(背)/休/推/拉/核心/休
      return (() => {
        const push = [...byGroup('chest'), ...byGroup('shoulder')];
        const pull = byGroup('back');
        const core = byGroup('core');
        const rows = [];
        const seq = ['push', 'pull', '-', 'push', 'pull', 'core', '-'];
        for (let wd = 0; wd < 7; wd++) {
          const k = seq[wd];
          if (k === '-') { rows.push(Array(n).fill(null)); continue; }
          const src = k === 'push' ? push : k === 'pull' ? pull : core;
          const row = [];
          for (let i = 0; i < n; i++) row.push(src[(wd + i) % src.length]?.id ?? null);
          rows.push(row);
        }
        return rows;
      })();
    default:
      return null;
  }
}

export function dayLogs(state, dateStr) {
  return state.logs?.[dateStr] || [];
}

export function setsDone(logs, actionId) {
  return logs.filter((l) => l.actionId === actionId).length;
}

/** 波次状态：1..N */
export function waveState(state, dateStr, index) {
  return state.waves?.[dateStr]?.[String(index)] || { status: 'pending' };
}

export function buildDay(state, dateStr, now = new Date()) {
  const s = state.settings;
  const wd = isWorkday(dateStr, s);

  if (!wd.work) {
    return {
      date: dateStr,
      active: false,
      reason: wd.reason,
      actions: [],
      waves: [],
      target: { sets: 0, reps: 0 },
      done: { sets: 0, reps: 0 },
      currentWave: 0,
      wavesDone: 0,
      wavesTotal: 0,
    };
  }

  // v2: 用 resolveDayPlan 替代旧的 pickActions + swaps
  const ids = resolveDayPlan(state, dateStr);
  const chosen = ids.map((id) => ACTION_MAP[id]).filter(Boolean);

  const logs = dayLogs(state, dateStr);

  const actions = chosen.map((a) => ({
    id: a.id,
    name: a.name,
    group: a.group,
    groupLabel: a.groupLabel,
    primary: a.primary,
    secondary: a.secondary,
    posture: a.posture,
    cues: a.cues,
    mistakes: a.mistakes,
    breath: a.breath,
    body: a.body,
    svg: a.svg || a.id,
    sets: s.setsPerAction,
    reps: s.repsPerSet,   // 设置里的「每组次数」为准，a.reps 只作为库里的参考值
    setsDone: Math.min(setsDone(logs, a.id), s.setsPerAction),
  }));

  const waveCount = s.reminders.length;
  const waves = s.reminders.map((time, i) => ({
    index: i + 1,
    time,
    minutes: minutesOf(time),
    actions: actions.map((a) => a.id),
    reps: actions.reduce((sum, a) => sum + a.reps, 0),
    target: actions.length,
    state: waveState(state, dateStr, i + 1),
  }));

  // 某一波算完成 = 这一波该练的每个动作都至少做了第 i 组
  const minSets = actions.length ? Math.min(...actions.map((a) => a.setsDone)) : 0;
  const wavesDone = Math.min(minSets, waveCount);

  const doneReps = actions.reduce((sum, a) => sum + a.setsDone * a.reps, 0);
  const targetReps = actions.reduce((sum, a) => sum + a.sets * a.reps, 0);

  // 当前该做哪一波：第一个还没做完、也没被跳过的
  let currentWave = 0;
  for (let i = 1; i <= waveCount; i += 1) {
    const st = waveState(state, dateStr, i);
    if (st.status === 'skipped') continue;
    if (i <= wavesDone) continue;
    currentWave = i;
    break;
  }

  return {
    date: dateStr,
    active: true,
    reason: wd.reason,
    actions,
    waves,
    target: { sets: actions.length * s.setsPerAction, reps: targetReps },
    done: { sets: actions.reduce((n, a) => n + a.setsDone, 0), reps: doneReps },
    currentWave,
    wavesDone,
    wavesTotal: waveCount,
    nowMinutes: nowMinutes(now),
  };
}

/** 一周 7 天的概览（周一开头） */
export function buildWeek(state, dateStr) {
  const base = parseDate(dateStr);
  const dow = (base.getDay() + 6) % 7; // 周一 = 0
  const monday = addDays(dateStr, -dow);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const day = buildDay(state, d);
    return {
      date: d,
      active: day.active,
      reason: day.reason,
      reps: day.done.reps,
      target: day.target.reps,
      ratio: day.target.reps ? day.done.reps / day.target.reps : 0,
      wavesDone: day.wavesDone,
      wavesTotal: day.wavesTotal,
    };
  });
}

export { ACTION_MAP, ACTIONS };
