// 排课：给定一天，算出「做哪几个动作、几点提醒、做到什么程度」。
// 规则来自 PLAN.md §6：每天 3 个动作，每个 3 组，分 3 波，每波每个动作 1 组。
import { ACTIONS, ACTION_MAP } from './actions.mjs';
import { isWorkday } from './holidays.mjs';
import { addDays, minutesOf, nowMinutes, parseDate } from './store.mjs';

const GROUP_ORDER = ['chest', 'back', 'shoulder', 'core', 'arm', 'mobility'];
const DAY0 = '2026-01-05'; // 一个周一，用来做轮转基准

export function poolFor(settings) {
  return ACTIONS.filter((a) => !a.equipment || a.equipment === settings.equipment);
}

/** 这天练哪几个动作（不带任何进度信息） */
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

  const picked = pickActions(dateStr, s);
  const logs = dayLogs(state, dateStr);
  // 今天手动换过的动作优先（state.swaps[date][index] = actionId）
  const swaps = state.swaps?.[dateStr] || {};
  const chosen = picked.map((a, i) => (swaps[String(i)] && ACTION_MAP[swaps[String(i)]]) || a);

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
