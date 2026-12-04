// 生成动作动图：把 lib/actions.mjs 里的关节数据变成会循环的 SVG。
// 用法：npm run svg   （输出到 assets/svg/<id>.svg）
//
// 几个要点：
// 1. 只做旋转——峰值帧的关节点会按静息帧的肢体长度归一化，避免"胳膊变长"。
// 2. 骨骼用嵌套 <g> + animateTransform：上臂转，前臂跟着转，肘不会脱臼。
// 3. 弹力带用 <animate attributeName="d"> 在两个手位之间插值，所以它是跟着手动、又不去拽身体。
// 4. 肌肉热区是半透明椭圆，透明度跟着节奏呼吸。

import { writeFileSync, mkdirSync } from 'node:fs';
import { ACTIONS, SKELETON } from '../lib/actions.mjs';

const D = Math.PI / 180;
const OUT = new URL('../assets/svg/', import.meta.url);
const G = SKELETON;

const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / D;
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const round = (n) => Math.round(n * 10) / 10;

function rot(p, c, d) {
  if (!d) return [p[0], p[1]];
  const r = d * D, s = Math.sin(r), co = Math.cos(r);
  const dx = p[0] - c[0], dy = p[1] - c[1];
  return [c[0] + dx * co - dy * s, c[1] + dx * s + dy * co];
}

// 从 from 出发、方向指向 to、长度固定为 L
function along(from, to, L) {
  const a = ang(from, to) * D;
  return [from[0] + Math.cos(a) * L, from[1] + Math.sin(a) * L];
}

// 线段：四个坐标必须是四个属性
const seg = (a, b, w, cls = '') =>
  `<line${cls ? ` class="${cls}"` : ''} x1="${round(a[0])}" y1="${round(a[1])}" x2="${round(b[0])}" y2="${round(b[1])}" stroke-width="${w}"/>`;

function build(action) {
  const { anim } = action;
  const hip = G.hip, sh = G.shoulder;

  const upperLen = len(sh, anim.rest.elbow);
  const foreLen = len(anim.rest.elbow, anim.rest.hand);

  const elbowP = along(sh, anim.peak.elbow, upperLen);
  const handP = along(elbowP, anim.peak.hand, foreLen);

  // 三个旋转角（度）：上臂、前臂（相对上臂）、躯干
  const upperD = ang(sh, elbowP) - ang(sh, anim.rest.elbow);
  const foreD = ang(elbowP, handP) - ang(anim.rest.elbow, anim.rest.hand) - upperD;
  const tFrom = anim.torso.from;
  const tTo = anim.torso.to;

  const moving = Math.abs(upperD) > 0.4 || Math.abs(foreD) > 0.4 || Math.abs(tTo - tFrom) > 0.4;

  // 手在世界坐标里的位置：躯干 → 上臂 → 前臂，三层嵌套旋转
  const handWorld = (torsoDeg, uDeg, fDeg) => {
    let p = rot(anim.rest.hand, anim.rest.elbow, fDeg);
    p = rot(p, sh, uDeg);
    return rot(p, hip, torsoDeg);
  };

  const hRest = handWorld(tFrom, 0, 0);
  const hPeak = handWorld(tTo, upperD, foreD);
  const anchor = anim.anchor;

  // 弹力带的弧度：控制点往远离身体的一侧鼓
  const ctrl = (a, b) => {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const d1 = Math.hypot(mx + nx * 18 - hip[0], my + ny * 18 - hip[1]);
    const d2 = Math.hypot(mx - nx * 18 - hip[0], my - ny * 18 - hip[1]);
    const s = d1 > d2 ? 1 : -1;
    return [mx + nx * 18 * s, my + ny * 18 * s];
  };
  const bandPath = (a, b) => {
    const c = ctrl(a, b);
    return `M${round(a[0])} ${round(a[1])}Q${round(c[0])} ${round(c[1])} ${round(b[0])} ${round(b[1])}`;
  };

  const dur = '2.8s';
  const spline = '.35 0 .25 1;0 0 1 1;.35 0 .25 1';
  const animT = (from, to, center) => to === null ? '' : `
      <animateTransform attributeName="transform" type="rotate" dur="${dur}" repeatCount="indefinite"
        keyTimes="0;.42;.56;1" values="${round(from)} ${center[0]} ${center[1]};${round(to)} ${center[0]} ${center[1]};${round(to)} ${center[0]} ${center[1]};${round(from)} ${center[0]} ${center[1]}"
        calcMode="spline" keySplines="${spline}"/>`;

  // 手部行进轨迹：绕肩（是手臂在推）还是绕髋（是躯干在卷）
  const armSwing = Math.abs(upperD) + Math.abs(foreD);
  const sweepC = Math.abs(tTo - tFrom) > armSwing ? hip : sh;
  const r = len(sweepC, hRest);
  const cross = (hPeak[0] - sweepC[0]) * (hRest[1] - sweepC[1]) - (hPeak[1] - sweepC[1]) * (hRest[0] - sweepC[0]);
  const sweep = cross > 0 ? 1 : 0;

  const muscles = anim.muscles.map((m) => `
    <ellipse class="m-${m.color}" cx="${m.cx}" cy="${m.cy}" rx="${m.rx}" ry="${m.ry}"
      transform="rotate(${m.rot} ${m.cx} ${m.cy})">
      <animate attributeName="opacity" values=".32;.75;.32" dur="${dur}" repeatCount="indefinite"
        keyTimes="0;.5;1"/>
    </ellipse>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" class="figure" data-action="${action.id}">
  <style>
    .figure .bone{stroke:#3C3C3C;stroke-linecap:round;fill:none}
    .figure .chair{fill:#F2F2F2;stroke:#E6E6E6;stroke-width:2}
    .figure .chairline{stroke:#E6E6E6;stroke-width:7;stroke-linecap:round}
    .figure .m-primary{fill:#FF4B4B}
    .figure .m-secondary{fill:#FFC800}
    .figure .band{stroke:#58CC02;stroke-width:5.5;fill:none;stroke-linecap:round}
    .figure .traj{stroke:#C9C9C9;stroke-width:2;stroke-dasharray:4 5;fill:none}
    .figure .face{fill:#fff}
  </style>
  <defs>
    <marker id="ar-${action.id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
      <path d="M0 0 L10 5 L0 10 z" fill="#C9C9C9"/>
    </marker>
  </defs>

  <!-- 弹力带：画在椅子之前，穿到椅背后面的那段会被挡住 -->
  <path class="band" d="${bandPath(hRest, anchor)}">
    <animate attributeName="d" dur="${dur}" repeatCount="indefinite" keyTimes="0;.42;.56;1"
      values="${bandPath(hRest, anchor)};${bandPath(hPeak, anchor)};${bandPath(hPeak, anchor)};${bandPath(hRest, anchor)}"
      calcMode="spline" keySplines="${spline}"/>
  </path>

  <!-- 椅子 -->
  <g class="chair">
    <rect x="${G.chair.back.x}" y="${G.chair.back.y}" width="${G.chair.back.w}" height="${G.chair.back.h}" rx="${G.chair.back.r}"/>
    <rect x="${G.chair.seat.x}" y="${G.chair.seat.y}" width="${G.chair.seat.w}" height="${G.chair.seat.h}" rx="${G.chair.seat.r}"/>
  </g>
  <g class="chairline">
    ${G.chair.legs.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join('\n    ')}
  </g>

  <!-- 腿：坐姿，不动 -->
  <g class="bone">
    ${seg(hip, G.knee, 14)}
    ${seg(G.knee, G.ankle, 12)}
    ${seg(G.ankle, G.toe, 9)}
  </g>

  <!-- 上身 -->
  <g>${animT(tFrom, tTo, hip)}
    ${seg(hip, sh, 16, 'bone')}
    ${seg(sh, [sh[0] + 4, sh[1] - 10], 9, 'bone')}

    <!-- 激活的肌群（画在手臂下面，像皮肤上的热区） -->
    ${muscles}

    <!-- 手臂 -->
    <g>${animT(0, upperD || null, sh)}
      ${seg(sh, anim.rest.elbow, 10, 'bone')}
      <g>${animT(0, foreD || null, anim.rest.elbow)}
        ${seg(anim.rest.elbow, anim.rest.hand, 9, 'bone')}
        <circle cx="${anim.rest.hand[0]}" cy="${anim.rest.hand[1]}" r="6.5" fill="#3C3C3C"/>
      </g>
    </g>

    <!-- 头 -->
    <circle cx="${G.head[0]}" cy="${G.head[1]}" r="${G.headR}" fill="#3C3C3C"/>
    <circle class="face" cx="${G.head[0] + 8}" cy="${G.head[1] - 3}" r="2.6"/>
    <path class="face" d="M${G.head[0] + 5} ${G.head[1] + 7} q5 4.5 9 -.8" stroke="#fff" stroke-width="2.2"
      fill="none" stroke-linecap="round"/>
  </g>

  ${moving ? `<path class="traj" d="M${round(hRest[0])} ${round(hRest[1])}A${round(r)} ${round(r)} 0 0 ${sweep} ${round(hPeak[0])} ${round(hPeak[1])}" marker-end="url(#ar-${action.id})"/>` : ''}
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
for (const a of ACTIONS) {
  const svg = build(a);
  writeFileSync(new URL(`${a.id}.svg`, OUT), svg);
  console.log('✓', `${a.id}.svg`, (svg.length / 1024).toFixed(1) + 'KB');
}
