// 久坐搭子 · 前端（原生 JS，无构建、无依赖）
import { bodyMapSVG } from '/assets/bodymap.js';

const app = document.getElementById('app');
const tabsEl = document.getElementById('tabs');
const toastEl = document.getElementById('toast');

const TABS = [
  { id: 'today', label: '今日', icon: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>' },
  { id: 'plan', label: '计划', icon: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="2"/>' },
  { id: 'library', label: '动作', icon: '<path d="M4 5.5A2.5 2.5 0 016.5 3H19v16H6.5A2.5 2.5 0 004 21.5z"/><path d="M8 7h7"/>' },
  { id: 'board', label: '看板', icon: '<path d="M5 19V11"/><path d="M11 19V5"/><path d="M17 19v-6"/>' },
  { id: 'settings', label: '设置', icon: '<path d="M5 7h8M17.5 7H19M5 12h2M11.5 12H19M5 17h8M17.5 17H19"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="15" cy="17" r="2.2"/>' },
];

const WEEKDAY_LABEL = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const PRESETS = [
  { id: 'fullbody', label: '全身循环' },
  { id: 'upper', label: '上肢为主' },
  { id: 'pushpull', label: '推拉交替' },
];

const GROUP_LABEL = {
  chest: '胸', back: '背', shoulder: '肩', core: '核心', arm: '手臂', mobility: '活动度',
};

let S = null;
let busy = false;
let calYm = null;      // 月历当前显示的月份 YYYY-MM
let calFocus = null;   // 点中的那一天
let planPicker = null; // { weekday, slot } or null
const calCache = new Map();
const svgCache = new Map();
const svg3Cache = new Map();
const mapCache = new Map();

const MAP_FILL = { primary: '#FF4B4B', secondary: '#FFC800' };

// 动作 → 人体图（主练红、协同黄）。按 id+尺寸缓存，避免每次轮询都重画。
// 动作 → 人体图（主练红、协同黄）。正/背面各一张，只出有肌肉的那几面。
const FRONT_MUSCLES = new Set(['chest', 'abs', 'obliques', 'front-delts', 'biceps', 'forearms', 'quads', 'shins']);

function actMaps(a, size) {
  if (!a || !a.body) return '';
  const key = `${a.id}|${size}|duo`;
  if (mapCache.has(key)) return mapCache.get(key);
  const all = [...(a.body.primary || []), ...(a.body.secondary || [])];
  const sides = [];
  if (all.some((s) => FRONT_MUSCLES.has(s))) sides.push('front');
  if (all.some((s) => !FRONT_MUSCLES.has(s))) sides.push('back');
  if (!sides.length) sides.push(a.body.view || 'front');
  const html = sides
    .map((view) => {
      const colors = {};
      for (const s of a.body.secondary || []) if (FRONT_MUSCLES.has(s) === (view === 'front')) colors[s] = MAP_FILL.secondary;
      for (const s of a.body.primary || []) if (FRONT_MUSCLES.has(s) === (view === 'front')) colors[s] = MAP_FILL.primary;
      return bodyMapSVG({ view, colors, size });
    })
    .join('');
  mapCache.set(key, html);
  return html;
}

function actMap(a, size) {
  if (!a || !a.body) return '';
  const key = `${a.id}|${size}|${a.body.view}`;
  if (mapCache.has(key)) return mapCache.get(key);
  const colors = {};
  for (const s of a.body.secondary || []) colors[s] = MAP_FILL.secondary;
  for (const s of a.body.primary || []) colors[s] = MAP_FILL.primary;
  const svg = bodyMapSVG({ view: a.body.view || 'front', colors, size });
  mapCache.set(key, svg);
  return svg;
}

// 看板用：把按肌群分的训练量摊到人体图的每块肌肉上，1–5 档
const GROUP_MUSCLES = {
  chest: ['chest'],
  back: ['lats', 'traps'],
  shoulder: ['front-delts', 'rear-delts'],
  core: ['abs', 'obliques'],
  arm: ['biceps', 'triceps', 'forearms'],
};

function heatBody(size = 128) {
  const max = Math.max(1, ...Object.values(S.heat || {}));
  const front = {};
  const back = {};
  const frontSet = new Set(['chest', 'abs', 'obliques', 'front-delts', 'biceps', 'forearms', 'quads', 'shins']);
  for (const [g, v] of Object.entries(S.heat || {})) {
    const level = v > 0 ? Math.max(1, Math.ceil((v / max) * 5)) : 0;
    for (const slug of GROUP_MUSCLES[g] || []) {
      if (frontSet.has(slug)) front[slug] = level;
      else back[slug] = level;
    }
  }
  const has = max > 1 || Object.values(S.heat || {}).some((v) => v > 0);
  if (!has) return `<div class="empty-heat">还没有数据。做完第一组，这里就会亮起来。</div>`;
  return `<div class="heatbody">
    ${bodyMapSVG({ view: 'front', heat: front, size })}
    ${bodyMapSVG({ view: 'back', heat: back, size })}
  </div>
  <div class="heatlegend"><span>少</span>
    ${['#C4ECA2', '#8FDD4A', '#58CC02', '#2FA300'].map((c) => `<i style="background:${c}"></i>`).join('')}
    <span>多</span></div>`;
}

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  return TABS.some((t) => t.id === h) ? h : 'today';
}

function toast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove('show'), ms);
}

function fly(x, y, text) {
  const el = document.createElement('div');
  el.className = 'fly';
  el.textContent = text;
  el.style.left = `${x - 18}px`;
  el.style.top = `${y - 28}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

// ------------------------------------------------------------------ 数据

const VIEW_LABEL = { front: '正面', side: '侧面', back: '背面', quarter: '斜角' };
// 点一下切下一个视角；顺序 = 侧面 → 斜角 → 正面 → 背面
const VIEW_ORDER = ['side', 'quarter', 'front', 'back'];
const START_VIEW = 'quarter'; // 3D 动图从斜角起，站姿动作的侧面太瘦
const VIEWS_ALL = ['side', 'quarter', 'front', 'back'];
let detailId = null;   // 正在看详情的动作 id
const figView = new Map();
// 自动轮播：同一张图按这个节奏换视角（只在动作库和今日页开着）
const VIEW_DWELL = 3200;
let viewTimer = 0;
const viewAuto = new Map();   // id -> 下一次该换的时间
async function loadSvgs() {
  const ids = (S?.actions || []).map((a) => a.id);
  await Promise.all(ids.map(async (id) => {
    const jobs = [];
    if (!svgCache.has(id)) jobs.push(fetch(`/assets/svg/${id}.svg`).then((r) => r.ok ? r.text() : null).then((t) => t && svgCache.set(id, t)).catch(() => {}));
    for (const v of ['front', 'back', 'quarter']) {
      const key = `${id}-${v}`;
      if (!svg3Cache.has(key)) jobs.push(fetch(`/assets/svg3/${key}.svg`).then((r) => r.ok ? r.text() : null).then((t) => t && svg3Cache.set(key, t)).catch(() => {}));
    }
    await Promise.all(jobs);
  }));
}

// 3D 烘焙图（WebP 动图，12 个动作都有；不在集合里的会退回 2D SVG）
const FIG3D_IDS = new Set(['seated-press','seated-row','seated-crunch','seated-fly','straight-pulldown','shoulder-press','lateral-raise','external-rotation','seated-curl','seated-triceps','seated-antirotation','chest-opener','w-pulldown']);
function fig3dHTML(id, v) {
  if (!FIG3D_IDS.has(id)) return null;
  return `<img class="fig3d" src="/assets/fig3d/${id}-${v}.webp" alt="">`;
}

function viewSVGRaw(id, v) {
  const f = fig3dHTML(id, v);
  if (f) return f;
  return v === 'side' ? svgCache.get(id) : svg3Cache.get(`${id}-${v}`);
}

function viewSVG(id) {
  const v = figView.get(id) || START_VIEW;
  return viewSVGRaw(id, v);
}

startViewTicker();

async function refresh() {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    S = await res.json();
    calCache.clear();
    await loadSvgs();
    if (S) render();
  } catch (e) {
    console.error('[desk-buddy] refresh failed', e);
    app.innerHTML = S
      ? `<div class="empty">这一页没渲染出来：${esc(String(e && e.message ? e.message : e))}<br>切到别的页签再回来试试。</div>`
      : '<div class="empty">连不上本机服务。<br>关掉窗口不代表退出，服务应该还在跑。</div>';
  }
}

async function api(path, opts) {
  const res = await fetch(path, opts);
  try { return await res.json(); } catch { return {}; }
}

// ------------------------------------------------------------------ 渲染

function render() {
  if (!S) return;
  tabsEl.innerHTML = TABS.map((t) => (
    `<a href="#/${t.id}" class="${route() === t.id ? 'on' : ''}">
      <svg class="tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"
           stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg>${t.label}
    </a>`
  )).join('');

  // 设置页正在输入时，不要因为轮询把输入框重建掉
  const active = document.activeElement;
  if (route() === 'settings' && active && app.contains(active) && active !== app) return;

  const r = route();
  if (r === 'today') app.innerHTML = pageToday();
  else if (r === 'plan') {
    // pagePlan is async; render a placeholder then replace when resolved
    app.innerHTML = topbar() + '<div class="empty">加载中…</div>';
    pagePlan().then((html) => {
      if (route() === 'plan') {
        app.innerHTML = html;
        mountSvgs();
      }
    });
  }
  else if (r === 'library') app.innerHTML = pageLibrary();
  else if (r === 'board') app.innerHTML = pageBoard();
  else app.innerHTML = pageSettings();

  mountSvgs();
  mountDetail();
  viewAuto.clear();
  if (r === 'board') fillCalendar();
}

function mountSvgs() {
  for (const el of app.querySelectorAll('[data-svg]')) {
    const id = el.dataset.svg;
    const fixed = el.dataset.fix; // 今日页固定用侧面，不跟着轮播
    const svg = fixed ? viewSVGRaw(id, fixed) : viewSVG(id);
    if (!svg) continue;
    const v = fixed || figView.get(id) || START_VIEW;
    el.innerHTML = svg + (fixed ? '' : `<span class="view-tag">${VIEW_LABEL[v]}</span>`);
  }
}

function startViewTicker() {
  if (viewTimer) return;
  viewTimer = setInterval(() => {
    const now = performance.now();
    let changed = false;
    for (const el of app.querySelectorAll('[data-svg]')) {
      if (el.dataset.fix) continue; // 固定视角的图不参与轮播
      const id = el.dataset.svg;
      if (!viewAuto.has(id)) viewAuto.set(id, now + VIEW_DWELL + Math.random() * 800);
      if (now < viewAuto.get(id)) continue;
      const cur = figView.get(id) || START_VIEW;
      figView.set(id, VIEW_ORDER[(VIEW_ORDER.indexOf(cur) + 1) % VIEW_ORDER.length]);
      viewAuto.set(id, now + VIEW_DWELL);
      changed = true;
    }
    if (changed) mountSvgs();
  }, 80);
}

function detailHTML(id) {
  const a = (S.actions || []).find((x) => x.id === id);
  if (!a) return '';
  const today = (S.day?.actions || []).find((x) => x.id === id);
  const reps = S.settings.repsPerSet;
  const sets = today ? today.sets : S.settings.setsPerAction;
  const done = today ? today.setsDone : 0;

  const cells = VIEWS_ALL.map((v) => {
    const svg = viewSVGRaw(id, v);
    if (!svg) return '';
    return `<div class="dv"><div class="dv-fig">${svg}</div><div class="dv-cap">${VIEW_LABEL[v]}</div></div>`;
  }).join('');

  return `<div class="detail-wrap">
    <div class="detail-scrim" data-detail-close="1"></div>
    <div class="detail">
      <div class="detail-bar"></div>
      <div class="detail-head">
        <div>
          <div class="detail-title">${esc(a.name)} <span class="tag p">${esc(a.groupLabel)}</span></div>
          <div class="detail-sub">${esc(a.posture === 'seated' ? '坐姿' : '站姿')} · 每组 ${reps} 个 × ${sets} 组${today ? ` · 今天 ${done}/${sets} 组` : ''}</div>
        </div>
        <button class="sheet-x" data-detail-close="1">✕</button>
      </div>
      <div class="dv-grid">${cells}</div>
      <div class="dv-muscle">${actMaps(a, 92)}</div>
      <div class="tagrow" style="margin-top:2px">
        ${a.primary.map((m) => `<span class="tag p">${esc(m)}</span>`).join('')}
        ${a.secondary.map((m) => `<span class="tag s">${esc(m)}</span>`).join('')}
      </div>
      <div class="sectlabel">发力要点</div>
      <ul class="list">${a.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <div class="sectlabel">常见错误</div>
      <ul class="list bad">${a.mistakes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <div class="sectlabel">呼吸</div>
      <div style="font-size:13.5px;color:#5C5C5C">${esc(a.breath)}</div>
      ${today && done < sets ? `<div style="margin-top:16px"><button class="btn" data-act="set" data-id="${a.id}">这组做完了 · +${reps}</button></div>` : ''}
      <div style="height:10px"></div>
    </div>
  </div>`;
}

function mountDetail() {
  // 轮询会重建整页，详情得自己记住滚动位置，不然每 20 秒跳回顶部
  const prev = document.querySelector('.detail');
  const scroll = prev ? prev.scrollTop : 0;
  prev?.parentElement?.remove();
  if (!detailId) return;
  const html = detailHTML(detailId);
  if (!html) { detailId = null; return; }
  app.insertAdjacentHTML('beforeend', html);
  const box = app.querySelector('.detail');
  if (box) box.scrollTop = scroll;
  app.querySelectorAll('.detail .dv-fig svg').forEach((svg) => {
    // 详情里四张图一起动没意义，统一停在同一帧更好对比
    try { svg.pauseAnimations(); svg.setCurrentTime(0.55); } catch { /* 忽略 */ }
  });
}

function topbar() {
  const p = S.profile;
  return `<div class="topbar">
    <div class="brand">
      <div class="brand-mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round">
          <path d="M7 4v7"/><path d="M6 11h10"/><path d="M8 11.5V19"/><path d="M15 11.5V19"/>
          <path d="M17.5 5.5c2.2 1.6 2.2 4.8 0 6.4" stroke="#D7FFB8"/>
        </svg>
      </div>
      <div>
        <div class="brand-name">久坐搭子</div>
        <div class="brand-sub">带薪健身 · 一天三波</div>
      </div>
    </div>
    <div class="pillstat">🔥 ${p.streak}</div>
    <div class="pillstat xp">Lv.${p.level.level}</div>
  </div>`;
}

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** 计划页：7 张日卡 × N 槽位，点击槽位弹选择器 */
async function pagePlan() {
  let wp;
  try {
    const r = await fetch('/api/weekplan');
    wp = await r.json();
  } catch { return topbar() + '<div class="empty">加载失败</div>'; }
  if (!wp.ok) return topbar() + `<div class="empty">${esc(wp.error || '未知错误')}</div>`;
  const plan = wp.plan;
  const n = wp.actionsPerDay;
  const acts = S.actions;
  const actMap = Object.fromEntries(acts.map((a) => [a.id, a]));

  const presetBtns = PRESETS.map((p) =>
    `<button class="preset-btn" data-act="preset" data-id="${p.id}">${esc(p.label)}</button>`
  ).join('');

  const cards = plan.map((row, wd) => {
    const slots = row.map((aid, slot) => {
      const a = aid ? actMap[aid] : null;
      const label = a ? esc(a.name) : '空';
      const cls = a ? `plan-slot filled g-${a.group}` : 'plan-slot empty';
      return `<button class="${cls}" data-act="plan-pick" data-wd="${wd}" data-slot="${slot}">
        <span class="slot-label">${label}</span>
        ${a ? `<span class="slot-group">${esc(a.groupLabel)}</span>` : ''}
      </button>`;
    }).join('');
    return `<div class="plan-card">
      <div class="plan-card-head">${WEEKDAY_LABEL[wd]}</div>
      <div class="plan-slots">${slots}</div>
    </div>`;
  }).join('');

  // 选择器弹窗
  let picker = '';
  if (planPicker) {
    const { weekday, slot } = planPicker;
    const curId = plan[weekday]?.[slot] ?? null;
    const list = acts.map((a) => {
      const isCur = a.id === curId;
      return `<button class="swaprow ${isCur ? 'cur' : ''}" data-act="picker-pick" data-id="${a.id}">
        <span class="swaprow-fig" data-svg="${a.id}" data-fix="side"></span>
        <span class="swaprow-info">
          <span class="swaprow-name">${esc(a.name)}${isCur ? ' (当前)' : ''}</span>
          <span class="swaprow-meta">${esc(a.groupLabel)}</span>
        </span>
      </button>`;
    }).join('');
    const clearBtn = curId ? `<button class="swaprow" data-act="picker-clear"><span class="swaprow-name">清空这个槽位</span></button>` : '';
    picker = `<div class="sheet-wrap">
      <div class="sheet-scrim" data-act="picker-close"></div>
      <div class="sheet">
        <div class="sheet-bar"></div>
        <div class="sheet-head">
          <b>${WEEKDAY_LABEL[weekday]} · 槽位 ${slot + 1}</b>
          <button class="sheet-x" data-act="picker-close">✕</button>
        </div>
        <div class="sheet-sub">选一个动作放进这个位置。</div>
        <div class="sheet-list">${clearBtn}${list}</div>
      </div>
    </div>`;
  }

  return `${topbar()}
    <div class="page-plan">
      <div class="plan-presets"><span class="preset-label">一键套用：</span>${presetBtns}</div>
      <div class="plan-grid">${cards}</div>
    </div>
    ${picker}`;
}

function pageToday() {
  const d = S.day;
  if (!d.active) return topbar() + restCard(d);

  const c = 2 * Math.PI * 46;
  const dash = (d.wavesTotal ? d.wavesDone / d.wavesTotal : 0) * c;
  const lvl = S.profile.level;
  const [yy, mm, dd] = d.date.split('-');
  const wd = WD[new Date(`${yy}-${mm}-${dd}T00:00:00`).getDay()];

  const waves = d.waves.map((w) => {
    const done = w.index <= d.wavesDone;
    const isNow = w.index === d.currentWave;
    const skipped = w.state?.status === 'skipped';
    return `<div class="wave ${done ? 'done' : ''} ${isNow ? 'now' : ''} ${skipped ? 'skip' : ''}">
      <b>${done ? '✓' : w.time}</b>
      <span>第 ${w.index} 波</span>
    </div>`;
  }).join('');

  const acts = d.actions.map((a, idx) => {
    const dots = Array.from({ length: a.sets }, (_, i) => `<i class="dot ${i < a.setsDone ? 'on' : ''}"></i>`).join('');
    const full = a.setsDone >= a.sets;
    return `<div class="act" data-detail-open="${a.id}">
      <div class="act-fig" data-svg="${a.id}" data-fix="side"></div>
      <div class="act-main">
        <div class="act-name">${esc(a.name)} <span class="tag p">${esc(a.groupLabel)}</span></div>
        <div class="act-muscle">${esc(a.primary.join('、'))} · 每组 ${a.reps} 个 × ${a.sets} 组</div>
        <div class="act-row">
          <div class="dots">${dots}<span class="dot-note">${a.setsDone}/${a.sets} 组</span></div>
          <button class="mini" data-act="set" data-id="${a.id}" ${full ? 'disabled' : ''}>
            ${full ? '已完成' : `+${a.reps}`}
          </button>
        </div>
      </div>
    </div>`;
  }).join('');

  const cur = d.currentWave;
  const curWave = d.waves.find((w) => w.index === cur);
  const allDone = d.wavesDone >= d.wavesTotal;
  const primary = allDone
    ? `<button class="btn" disabled>今天的三波都做完了 🎉</button>`
    : `<button class="btn" data-act="wave" data-wave="${cur}">完成第 ${cur} 波 · +${curWave ? curWave.reps : 0} 个</button>`;

  const subs = allDone ? '' : `<div class="row" style="margin-top:10px">
      <button class="btn sub flat" data-act="snooze" data-wave="${cur}" style="font-size:14px;padding:12px">延期 15 分钟</button>
      <button class="btn sub flat" data-act="skip" data-wave="${cur}" style="font-size:14px;padding:12px">这波跳过</button>
    </div>`;

  const undo = d.done.sets > 0
    ? `<div class="undo-row"><button class="linkbtn" data-act="undo">点错了？撤销上一次</button></div>`
    : '';

  return `${topbar()}
  <div class="card hero">
    <div class="ring">
      <svg width="108" height="108" viewBox="0 0 108 108">
        <circle class="ring-track" cx="54" cy="54" r="46"></circle>
        ${dash > 0 ? `<circle class="ring-fill" cx="54" cy="54" r="46" stroke-dasharray="${dash} ${c}"></circle>` : ''}
      </svg>
      <div class="ring-center"><div>
        <div class="ring-big">${d.done.sets}<span style="font-size:13px;color:#C9C9C9">/${d.target.sets}</span></div>
        <div class="ring-small">组</div>
      </div></div>
    </div>
    <div class="hero-text">
      <div class="hero-title">${wd} · 今天 ${d.done.reps}<span class="hero-of">/${d.target.reps} 次</span></div>
      <div class="hero-quote">${esc(S.quote)}</div>
      <div class="lvlbar"><i style="width:${Math.max(4, Math.round(lvl.progress * 100))}%"></i></div>
      <div class="lvl-note">Lv.${lvl.level} · 共 ${S.totals.reps} 次 · 还差 ${lvl.toNext} 次升到 Lv.${lvl.level + 1}</div>
    </div>
  </div>

  <div class="waves">${waves}</div>
  ${acts}
  <div style="margin-top:14px">${primary}</div>
  ${subs}
  ${undo}
  <div class="hint">${allDone ? '明天同一时间见' : (curWave && d.nowMinutes > curWave.minutes ? `第 ${curWave.index} 波 ${curWave.time} 已经到点了，做完点上面` : `下一波 ${curWave ? curWave.time : '—'}，会弹在屏幕右下角`)}</div>`;
}

function restCard(d) {
  const why = { weekend: '周末', holiday: '节假日', makeup: '补班' }[d.reason] || '休息日';
  return `<div class="card" style="text-align:center;padding:34px 18px">
    <div style="font-size:44px;margin-bottom:10px">🌤</div>
    <div style="font-size:19px;font-weight:800;margin-bottom:6px">今天是${why}，不用练</div>
    <div style="color:#8A8A8A;font-size:13.5px;line-height:1.7">
      连续记录 ${S.profile.streak} 天 · 历史最佳 ${S.profile.bestStreak} 天<br>
      休息日不会打断连续记录，放心。
    </div>
  </div>`;
}

function pageLibrary() {
  // 库页只放「一眼能挑」的信息，细节点进去看，不然 12 张卡全是字，翻不动
  const order = ['chest', 'back', 'shoulder', 'arm', 'core', 'mobility'];
  const groups = order
    .map((g) => ({ g, list: S.actions.filter((x) => x.group === g) }))
    .filter((x) => x.list.length);

  return `${topbar()}
  ${groups.map(({ g, list }) => `
    <div class="sectlabel" style="margin:14px 2px 8px">${GROUP_LABEL[g] || g} · ${list.length} 个</div>
    ${list.map((x) => `
      <div class="lib-card" data-detail-open="${x.id}">
        <div class="lib-head">
          <div class="lib-fig" data-svg="${x.id}"></div>
          <div style="flex:1;min-width:0">
            <div class="lib-title">${esc(x.name)}</div>
            <div class="tagrow">
              <span class="tag">${esc(x.posture === 'seated' ? '坐姿' : '站姿')}</span>
              <span class="tag">${S.settings.setsPerAction} 组 × ${S.settings.repsPerSet}</span>
            </div>
            <div class="tagrow">
              ${x.primary.map((m) => `<span class="tag p">${esc(m)}</span>`).join('')}
            </div>
          </div>
          <div class="lib-map">${actMaps(x, 76)}</div>
        </div>
      </div>`).join('')}
  `).join('')}
  <div class="hint">点任意一个动作，看四个视角和发力要点</div>`;
}
function calTitle() {
  const ym = calYm || (S?.today || '').slice(0, 7);
  const [y, m] = ym.split('-');
  return `${y} 年 ${Number(m)} 月`;
}

async function fillCalendar() {
  if (!calYm) calYm = (S?.today || '').slice(0, 7);
  const month = calYm;
  let data = calCache.get(month);
  if (!data) {
    data = await api(`/api/calendar?month=${month}`);
    calCache.set(month, data);
  }
  const box = document.getElementById('cal');
  if (!box || !data || !data.days) return;
  box.innerHTML = calInner(data);
}

const CAL_LEGEND = [
  ['full', '三波做完'],
  ['qualified', '差一波'],
  ['half', '做了一波'],
  ['miss', '没做'],
  ['rest', '休息'],
];

function calInner(data) {
  const cells = data.days.map((d) => {
    const cls = d.status === 'today' ? 'today' : d.status;
    const tip = d.status === 'future' || d.status === 'before'
      ? `${d.date}`
      : `${d.date} · ${d.wavesDone}/${d.wavesTotal} 波 · ${d.reps} 次`;
    return `<button class="cal-d ${cls} ${calFocus === d.date ? 'focus' : ''}" data-act="cal-day"
      data-date="${d.date}" title="${tip}">${d.day}</button>`;
  }).join('');

  // 每月 1 号前面补空格，让周一对齐
  const lead = data.days.length ? data.days[0].wk : 0;
  const blanks = Array.from({ length: lead }, () => '<span class="cal-d blank"></span>').join('');

  const focus = calFocus
    ? (() => {
        const d = data.days.find((x) => x.date === calFocus);
        if (!d) return '';
        const [y, m, dd] = d.date.split('-');
        const words = { full: '三波都做完了', qualified: '差一波，算达标', half: '做了一波', miss: '这天没动', rest: '休息日', before: '更早的记录没有', future: '还没到', today: '今天' };
        return `<div class="cal-focus">${Number(m)} 月 ${Number(dd)} 日 · ${words[d.status] || ''}${
          d.reps ? ` · ${d.reps} 次` : ''}</div>`;
      })()
    : '<div class="cal-focus dim">点一天能看到当天的完成情况</div>';

  const s = data.summary || {};
  return `
    <div class="cal-wk">${['一', '二', '三', '四', '五', '六', '日'].map((w) => `<span>${w}</span>`).join('')}</div>
    <div class="cal-grid">${blanks}${cells}</div>
    ${focus}
    <div class="cal-sum">这个月练了 <b>${s.trained || 0}</b> 天 · <b>${s.reps || 0}</b> 次${s.full ? ` · 满勤 ${s.full} 天` : ''}</div>
    <div class="cal-legend">${CAL_LEGEND.map(([k, t]) => `<i class="lg ${k}"></i>${t}`).join('')}</div>`;
}

function pageBoard() {
  const t = S.totals;
  const maxReps = Math.max(1, ...S.week.map((w) => w.target || 0));
  const week = S.week.map((w) => {
    const h = w.active && w.target ? Math.min(100, Math.round((w.reps / w.target) * 100)) : 0;
    const d = new Date(`${w.date}T00:00:00`);
    const today = w.date === S.today;
    return `<div class="daycell ${w.active ? '' : 'rest'} ${today ? 'today' : ''}">
      <i>${w.active ? `<em style="height:${h}%"></em>` : ''}</i>
      <b>${WD[d.getDay()].slice(1)}</b>
    </div>`;
  }).join('');

  const heatMax = Math.max(1, ...Object.values(S.heat));
  const heat = Object.keys(GROUP_LABEL)
    .filter((g) => S.heat[g])
    .map((g) => `<div class="heatrow">
      <span>${GROUP_LABEL[g]}</span>
      <div class="heatbar"><i style="width:${Math.round((S.heat[g] / heatMax) * 100)}%"></i></div>
      <em>${S.heat[g]}</em>
    </div>`).join('') || '<div class="hint">还没有数据，先做一组吧</div>';

  const badges = S.badges.map((b) => `<div class="badge ${b.owned ? 'own' : ''}">
    <em>${b.icon}</em><b>${esc(b.name)}</b><small>${esc(b.desc)}</small>
  </div>`).join('');

  return `${topbar()}
  <div class="card">
    <div class="sectlabel" style="margin-top:0">本周</div>
    <div class="weekrow">${week}</div>
  </div>
  <div class="card">
    <div class="cal-head">
      <button class="cal-nav" data-act="cal-prev" aria-label="上个月">‹</button>
      <div class="cal-title">${calTitle()}</div>
      <button class="cal-nav" data-act="cal-next" aria-label="下个月">›</button>
    </div>
    <div id="cal" class="cal-wrap"><div class="hint" style="padding:10px 0">正在算这个月…</div></div>
  </div>
  <div class="statgrid" style="margin-bottom:12px">
    <div class="stat"><b>${S.profile.streak}</b><span>连续天数</span></div>
    <div class="stat"><b>${S.profile.bestStreak}</b><span>历史最佳</span></div>
    <div class="stat"><b>${t.reps}</b><span>累计次数</span></div>
    <div class="stat"><b>${t.sets}</b><span>累计组数</span></div>
    <div class="stat"><b>${t.minutes}</b><span>累计分钟</span></div>
    <div class="stat"><b>${t.daysActive}</b><span>练过的天数</span></div>
  </div>
  <div class="card">
    <div class="sectlabel" style="margin-top:0">近 30 天肌群分布</div>
    ${heatBody()}
    ${heat}
  </div>
  <div class="card">
    <div class="sectlabel" style="margin-top:0">徽章</div>
    <div class="badges">${badges}</div>
  </div>`;
}

function pageSettings() {
  const s = S.settings;
  const today = S.today;
  const isOff = S.holidays.off.includes(today);
  const isWork = S.holidays.work.includes(today);

  const timeField = (label, key, idx) => `<div class="field">
    <label>${label}</label>
    <input type="time" value="${s.reminders[idx]}" data-set="reminders" data-idx="${idx}">
  </div>`;

  return `${topbar()}
  <div class="card">
    <div class="sectlabel" style="margin-top:0">提醒时间（每波一个）</div>
    ${timeField('第一波', 'reminders', 0)}
    ${timeField('第二波', 'reminders', 1)}
    ${timeField('第三波', 'reminders', 2)}
    <div class="field"><label>上班 / 下班</label>
      <input type="time" value="${s.workStart}" data-set="workStart">
      <input type="time" value="${s.workEnd}" data-set="workEnd">
    </div>
    <div class="field"><label>午休（不提醒）</label>
      <input type="time" value="${s.lunch[0]}" data-set="lunch" data-idx="0">
      <input type="time" value="${s.lunch[1]}" data-set="lunch" data-idx="1">
    </div>
    <div class="field"><label>延期多久再提醒</label>
      <input type="number" min="1" max="120" value="${s.snoozeMinutes}" data-set="snoozeMinutes"> 分钟
    </div>
  </div>

  <div class="card">
    <div class="sectlabel" style="margin-top:0">练多少</div>
    <div class="field"><label>每天几个动作</label>
      <input type="number" min="1" max="6" value="${s.actionsPerDay}" data-set="actionsPerDay">
    </div>
    <div class="field"><label>每个动作组数</label>
      <input type="number" min="1" max="10" value="${s.setsPerAction}" data-set="setsPerAction">
    </div>
    <div class="field"><label>每组次数</label>
      <input type="number" min="5" max="50" step="5" value="${s.repsPerSet}" data-set="repsPerSet">
    </div>
    <div class="hint" style="text-align:left;margin:6px 0 2px">
      今天一共 ${s.actionsPerDay * s.setsPerAction * s.repsPerSet} 次，分 ${s.reminders.length} 波、每波 ${s.actionsPerDay * s.repsPerSet} 次。
      换别的动作在今日页每张卡上点「换」。
    </div>
    <div class="field"><label>弹窗提醒</label>
      <div class="switch ${s.notify.enabled ? 'on' : ''}" data-toggle="notify"></div>
    </div>
    <div class="field"><label>跳过节假日</label>
      <div class="switch ${s.skipHolidays ? 'on' : ''}" data-toggle="skipHolidays"></div>
    </div>
    <div style="margin-top:12px">
      <button class="btn sub" data-act="test-notify">发一条测试提醒</button>
    </div>
  </div>

  <div class="card">
    <div class="sectlabel" style="margin-top:0">节假日</div>
    <div style="font-size:13px;color:#8A8A8A;line-height:1.6">今天 ${today}：
      ${isOff ? '<b style="color:#D63B3B">已设为假期</b>' : isWork ? '<b style="color:#0E86BD">已设为补班</b>' : (S.workday.work ? '上班日' : '休息日')}
    </div>
    <div class="holiday">
      <button class="hchip ${isOff ? 'off' : ''}" data-act="toggle-holiday" data-kind="off">今天放假</button>
      <button class="hchip ${isWork ? 'work' : ''}" data-act="toggle-holiday" data-kind="work">今天补班</button>
    </div>
    <div style="font-size:12px;color:#AFAFAF;margin-top:10px;line-height:1.6">
      节假日表在 data/holidays.json，可以自己改。${S.holidays.estimatedYears.length ? `（${S.holidays.estimatedYears.join('、')} 是预计值，等通知出来记得核对）` : ''}
    </div>
  </div>

  <div class="card">
    <div class="sectlabel" style="margin-top:0">数据</div>
    <div class="field"><label>开机自动启动</label>
      <div class="switch ${s.autostart ? 'on' : ''}" data-toggle="autostart"></div>
    </div>
    <div class="field"><label>配置文件</label><span style="font-size:12px;color:#AFAFAF">data/state.json</span></div>
    <div class="row" style="margin-top:10px">
      <button class="btn sub flat" onclick="location.href='/api/export'">导出备份</button>
      <button class="btn sub flat" data-act="open-window">打开窗口</button>
    </div>
    <div class="row" style="margin-top:10px">
      <button class="btn sub flat danger" data-act="quit">退出搭子</button>
    </div>
  </div>

  <div class="hint">关掉窗口 ≠ 退出。服务还在后台计时，到点照样提醒。</div>`;
}

// ------------------------------------------------------------------ 交互

async function doCheckin(actionId, ev) {
  if (busy) return;
  busy = true;
  try {
    const r = await api(`/api/checkin?actionId=${encodeURIComponent(actionId)}`);
    if (ev) fly(ev.clientX, ev.clientY, '+20');
    if (r.earned?.length) toast(`${r.earned[0].icon} 解锁徽章：${r.earned[0].name}`, 3200);
    await refresh();
    if (ev) {
      const el = app.querySelector(`[data-id="${actionId}"]`);
      if (el) el.classList.add('pop');
    }
  } finally { busy = false; }
}

async function doWave(n, ev) {
  if (busy) return;
  busy = true;
  try {
    const r = await api(`/api/wave/done?wave=${n}`);
    if (ev) fly(ev.clientX, ev.clientY, `+${r.created ? 60 : 0}`);
    if (r.earned?.length) toast(`${r.earned[0].icon} 解锁徽章：${r.earned[0].name}`, 3200);
    else toast(`第 ${n} 波 ✓`);
    await refresh();
  } finally { busy = false; }
}

app.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;

  if (act === 'set') return doCheckin(el.dataset.id, ev);
  if (act === 'wave') return doWave(Number(el.dataset.wave), ev);
  if (act === 'snooze') {
    await api(`/api/wave/snooze?wave=${el.dataset.wave}`);
    toast('好，15 分钟后叫你');
    return refresh();
  }
  if (act === 'skip') {
    await api(`/api/wave/skip?wave=${el.dataset.wave}`);
    toast('这波跳过了，剩下的还能补');
    return refresh();
  }
  if (act === 'plan-pick') {
    planPicker = { weekday: Number(el.dataset.wd), slot: Number(el.dataset.slot) };
    return render();
  }
  if (act === 'picker-close') {
    planPicker = null;
    return render();
  }
  if (act === 'picker-pick' || act === 'picker-clear') {
    if (!planPicker) return;
    const { weekday, slot } = planPicker;
    const actionId = act === 'picker-clear' ? null : el.closest('[data-id]')?.dataset.id;
    const r = await api('/api/weekplan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ weekday, slot, actionId }),
    });
    planPicker = null;
    if (r.error) { toast(r.error); return render(); }
    toast(actionId ? '已更新' : '已清空');
    return refresh();
  }
  if (act === 'preset') {
    const r = await api('/api/weekplan/preset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: el.dataset.id }),
    });
    if (r.error) { toast(r.error); return render(); }
    toast('已套用模板');
    return refresh();
  }
  if (act === 'cal-prev' || act === 'cal-next') {
    const ym = calYm || (S ? S.today.slice(0, 7) : '');
    const [y, m] = ym.split('-').map(Number);
    const dt = new Date(y, m - 1 + (act === 'cal-next' ? 1 : -1), 1);
    calYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    calFocus = null;
    return render();
  }
  if (act === 'cal-day') {
    calFocus = calFocus === el.dataset.date ? null : el.dataset.date;
    const box = document.getElementById('cal');
    const data = calCache.get(calYm);
    if (box && data) box.innerHTML = calInner(data);
    return;
  }
  if (act === 'test-notify') {
    await api('/api/notify/test');
    toast('弹窗应该在右下角');
    return;
  }
  if (act === 'undo') {
    const r = await api('/api/undo');
    if (r.removed) toast('已撤销一组');
    return refresh();
  }
  if (act === 'quit') {
    if (!confirm('退出后就不提醒了，确认？下次打开「启动.vbs」会重新起来。')) return;
    await api('/api/quit');
    document.body.innerHTML = '<div class="empty">搭子下班了。<br>要再叫它，双击目录里的「启动.vbs」。</div>';
    return;
  }
  if (act === 'toggle-holiday') {
    await api('/api/holidays/toggle', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date: S.today, kind: el.dataset.kind }),
    });
    return refresh();
  }
  if (act === 'open-window') {
    await api('/api/open-window');
    return;
  }
});

app.addEventListener('change', async (ev) => {
  const el = ev.target.closest('[data-set]');
  if (!el) return;
  const key = el.dataset.set;
  const patch = {};
  if (key === 'reminders' || key === 'lunch') {
    const arr = [...S.settings[key]];
    arr[Number(el.dataset.idx)] = el.value;
    patch[key] = arr;
  } else if (['snoozeMinutes', 'setsPerAction', 'repsPerSet', 'actionsPerDay'].includes(key)) {
    patch[key] = Number(el.value);
  } else {
    patch[key] = el.value;
  }
  await api('/api/settings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  toast('已保存');
  refresh();
});

app.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-detail-close]')) {
    detailId = null;
    mountDetail();
    return;
  }
  const open = ev.target.closest('[data-detail-open]');
  if (open && !ev.target.closest('[data-act]')) {
    detailId = open.dataset.detailOpen;
    mountDetail();
    document.querySelector('.detail')?.scrollTo(0, 0);
  }
});

app.addEventListener('click', async (ev) => {
  const sw = ev.target.closest('[data-toggle]');
  if (!sw) return;
  const key = sw.dataset.toggle;
  if (key === 'notify') {
    await api('/api/settings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ notify: { enabled: !S.settings.notify.enabled } }),
    });
  } else if (key === 'autostart') {
    const r = await api('/api/autostart', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: !S.settings.autostart }),
    });
    toast(r.autostart ? '开机就会自己起来' : '已取消开机自启');
  } else {
    await api('/api/settings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ [key]: !S.settings[key] }),
    });
  }
  refresh();
});

// 点动图 = 暂停 / 继续
app.addEventListener('click', (ev) => {
  const fig = ev.target.closest('.lib-fig');
  if (!fig) return;
  const svg = fig.querySelector('svg');
  if (!svg || !svg.pauseAnimations) return;
  if (svg.__paused) { svg.unpauseAnimations(); svg.__paused = false; fig.style.outline = 'none'; }
  else { svg.pauseAnimations(); svg.__paused = true; fig.style.outline = '3px solid #D8F3C4'; }
});

// ------------------------------------------------------------------ 启动

window.addEventListener('hashchange', () => { render(); });

(async function boot() {
  await refresh();
  if (!S) return;
  setInterval(refresh, 20000);

  // 服务端一有变化就推，省得等轮询
  try {
    const es = new EventSource('/api/events');
    es.addEventListener('update', () => { if (!busy) refresh(); });
  } catch { /* sse 不可用就靠轮询 */ }

  // 凌晨跨天时刷新一次页面
  setInterval(() => {
    const now = new Date();
    if (now.getHours() === 0 && now.getMinutes() < 1 && S && S.today !== now.toLocaleDateString('sv-SE')) {
      location.reload();
    }
  }, 60000);
})();
