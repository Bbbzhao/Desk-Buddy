// 生成动作动图：把 lib/actions.mjs 里的关节数据变成会循环的 SVG。
// 用法：npm run svg   （输出到 assets/svg/<id>.svg）
//
// 几个要点：
// 1. 只做旋转——峰值帧的关节点会按静息帧的肢体长度归一化，避免"胳膊变长"。
// 2. 身体用胶囊（粗线 + 圆头）拼，颜色分皮肤/上衣/短裤，像插画而不是火柴人。
// 3. 手臂、躯干是嵌套 <g> + animateTransform：上臂转，前臂跟着转，肘不会脱臼。
// 4. 弹力带用 <animate attributeName="d"> 在两个手位之间插值，所以它是跟着手动、又不去拽身体。
// 5. 肌群不画在这里——交给 assets/bodymap.js 的人体图。

import { writeFileSync, mkdirSync } from 'node:fs';
import { ACTIONS, SKELETON } from '../lib/actions.mjs';

const D = Math.PI / 180;
const OUT = new URL('../assets/svg/', import.meta.url);
const SK_DEFAULT = SKELETON;

const C = {
  skin: '#FFD3AE',
  skinDeep: '#EFB58A',
  shirt: '#C3D6E4',
  shirtDeep: '#8FAEC4',
  shorts: '#3E4A3D',
  hair: '#3A3A3A',
  shoe: '#454545',
  chair: '#E9EEF2',
  chairLine: '#C9D3DB',
  band: '#7FB33A',
  bandHi: '#A6D96A',
  bandDeep: '#5E8C27',
  traj: '#C9C9C9'
};

const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / D;
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const round = (n) => Math.round(n * 10) / 10;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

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

// 胶囊：一段圆头粗线。四个坐标必须是四个属性
const torsoPath = (hip, sh) => {
  const L = len(hip, sh) || 1;
  const u = [(sh[0] - hip[0]) / L, (sh[1] - hip[1]) / L];
  const r = [-u[1], u[0]];
  const s = L / 64;
  const P = (x, y) => [
    hip[0] + (r[0] * x + u[0] * y) * s,
    hip[1] + (r[1] * x + u[1] * y) * s
  ];
  const p = (x, y) => { const q = P(x, y); return `${round(q[0])} ${round(q[1])}`; };
  return [
    `M${p(-19, -3)}`,
    `L${p(-18, 16)}`,
    `L${p(-21, 34)}`,
    `Q${p(-20, 52)} ${p(-13, 58)}`,
    `L${p(-7, 61)}`,
    `Q${p(0, 64)} ${p(7, 61)}`,
    `L${p(13, 58)}`,
    `Q${p(20, 52)} ${p(21, 34)}`,
    `L${p(18, 16)}`,
    `L${p(19, -3)}`,
    `Q${p(0, -8)} ${p(-19, -3)}`,
    'Z'
  ].join(' ');
};

const collarPath = (hip, sh) => {
  const L = len(hip, sh) || 1;
  const u = [(sh[0] - hip[0]) / L, (sh[1] - hip[1]) / L];
  const r = [-u[1], u[0]];
  const s = L / 64;
  const P = (x, y) => [
    hip[0] + (r[0] * x + u[0] * y) * s,
    hip[1] + (r[1] * x + u[1] * y) * s
  ];
  const p = (x, y) => { const q = P(x, y); return `${round(q[0])} ${round(q[1])}`; };
  return `M${p(-7, 59)} Q${p(0, 64.5)} ${p(7, 59)}`;
};

const bone = (a, b, w, color) =>
  `<line x1="${round(a[0])}" y1="${round(a[1])}" x2="${round(b[0])}" y2="${round(b[1])}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;

function build(action) {
  const { anim } = action;
  const G = action.rig ? { ...SK_DEFAULT, ...action.rig } : SK_DEFAULT;
  const standing = action.pose === 'standing';
  const hip = G.hip, sh = G.shoulder, head = G.head;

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

  // 上衣轮廓 + 领口
  const torsoShape = torsoPath(hip, sh);
  const collar = collarPath(hip, sh);

  // 弹力带的弧度：控制点往远离身体的一侧鼓
  const ctrl = (a, b) => {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const B = anim.bulge ?? 16;
    const d1 = Math.hypot(mx + nx * B - hip[0], my + ny * B - hip[1]);
    const d2 = Math.hypot(mx - nx * B - hip[0], my - ny * B - hip[1]);
    const s = d1 > d2 ? 1 : -1;
    return [mx + nx * B * s, my + ny * B * s];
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

  // 袖子盖住上臂的前 44%
  const elbowRest = anim.rest.elbow;
  const handRest = anim.rest.hand;
  const sleeveEnd = lerp(sh, elbowRest, 0.44);
  const shortsEnd = lerp(hip, G.knee, 0.42);

  const tor = `rotate(${round(tFrom)} ${hip[0]} ${hip[1]})`;
  const hairTop = head[1] - G.headR - 1;

  const bandD = (p) => bandPath(p, anchor);
  const bandAnim = (color, w) => `<path d="${bandD(hRest)}" stroke="${color}" stroke-width="${w}">
      <animate attributeName="d" dur="${dur}" repeatCount="indefinite" keyTimes="0;.42;.56;1"
        values="${bandD(hRest)};${bandD(hPeak)};${bandD(hPeak)};${bandD(hRest)}"
        calcMode="spline" keySplines="${spline}"/>
    </path>`;
  const bandSVG = `<g fill="none" stroke-linecap="round">
    ${bandAnim(C.bandDeep, 7.5)}
    ${bandAnim(C.band, 5)}
  </g>
  <circle cx="${anchor[0]}" cy="${anchor[1]}" r="4.5" fill="none" stroke="${C.bandDeep}" stroke-width="3.2"/> `;

  const spot = (h, r) => {
    const at = lerp(sh, hip, h.t);
    return `<ellipse cx="${round(at[0] + h.dx)}" cy="${round(at[1] + h.dy)}" rx="${r}" ry="${Math.round(r * 0.86)}" fill="url(#hX-${action.id})">
      <animate attributeName="opacity" values=".5;.95;.5" dur="2.6s" repeatCount="indefinite"/>
    </ellipse>`;
  };
  const heatSVG = action.heat
    ? `<g class="heat" clip-path="url(#tp-${action.id})">
      ${spot(action.heat.p, 30).replace('hX', 'h1')}
      ${spot(action.heat.s, 20).replace('hX', 'h2')}
    </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${action.viewBox || '42 36 184 184'}" class="figure" data-action="${action.id}">
  <style>
    .figure .traj{stroke:${C.traj};stroke-width:2;stroke-dasharray:4 5;fill:none}
  </style>
  <defs>
    <marker id="ar-${action.id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
      <path d="M0 0 L10 5 L0 10 z" fill="${C.traj}"/>
    </marker>
    <clipPath id="tp-${action.id}"><path d="${torsoShape}"/></clipPath>
    <radialGradient id="h1-${action.id}" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#FF4B4B" stop-opacity=".9"/>
      <stop offset=".55" stop-color="#FF4B4B" stop-opacity=".42"/>
      <stop offset="1" stop-color="#FF4B4B" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="h2-${action.id}" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#FFC800" stop-opacity=".85"/>
      <stop offset=".55" stop-color="#FFC800" stop-opacity=".38"/>
      <stop offset="1" stop-color="#FFC800" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="sw-${action.id}" cx="50%" cy="35%" r="65%">
      <stop offset="0" stop-color="#EFEFEF"/><stop offset="1" stop-color="#F7F7F7"/>
    </radialGradient>
  </defs>

  <!-- 阴影 + 椅子 + 腿 -->
  ${standing ? `
  <ellipse cx="${round((G.ankle[0] + G.toe[0]) / 2)}" cy="${G.ankle[1] + 7}" rx="44" ry="6" fill="#EEEEEE"/>
  <g>
    ${bone(hip, G.knee, 26, C.skin)}
    <circle cx="${G.knee[0]}" cy="${G.knee[1]}" r="12.5" fill="${C.skin}"/>
    ${bone(G.knee, G.ankle, 20, C.skin)}
    ${bone(G.ankle, G.toe, 12, C.shoe)}
  </g>
  <ellipse cx="${hip[0]}" cy="${hip[1] + 2}" rx="19" ry="13" fill="${C.shorts}" transform="rotate(${round(tFrom)} ${hip[0]} ${hip[1]})"/>` : `
  <ellipse cx="168" cy="221" rx="52" ry="6" fill="#EEEEEE"/>

  <g>
    <rect x="${G.chair.back.x}" y="${G.chair.back.y}" width="${G.chair.back.w}" height="${G.chair.back.h}" rx="${G.chair.back.r}" fill="url(#sw-${action.id})" stroke="${C.chairLine}" stroke-width="2"/>
    <rect x="${G.chair.seat.x}" y="${G.chair.seat.y}" width="${G.chair.seat.w}" height="${G.chair.seat.h}" rx="${G.chair.seat.r}" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    ${G.chair.legs.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.chairLine}" stroke-width="7" stroke-linecap="round"/>`).join('\n    ')}
  </g>

  <g>
    ${bone(hip, G.knee, 24, C.skin)}
    <circle cx="${G.knee[0]}" cy="${G.knee[1]}" r="12" fill="${C.skin}"/>
    ${bone(G.knee, G.ankle, 18, C.skin)}
    ${bone(G.ankle, G.toe, 12, C.shoe)}
  </g>
  <ellipse cx="${hip[0]}" cy="${hip[1] + 4}" rx="20" ry="12.5" fill="${C.shorts}" transform="rotate(${round(tFrom)} ${hip[0]} ${hip[1]})"/>`}
  ${bandSVG}

  <!-- 上身 -->
  <g transform="${tor}">${animT(tFrom, tTo, hip)}
    <!-- 躯干：粗带 + 肩部椭圆 -->
    <path d="${torsoShape}" fill="${C.shirt}"/>
    <path d="${collar}" fill="none" stroke="${C.shirtDeep}" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>
    ${heatSVG}

    <!-- 脖子 + 头 -->
    ${bone(lerp(sh, head, 0.68), head, 14, C.skin)}
    <circle cx="${head[0]}" cy="${head[1]}" r="${G.headR}" fill="${C.skin}"/>
    <path d="M${head[0] - G.headR} ${head[1] - 1} a${G.headR} ${G.headR} 0 0 1 ${G.headR * 2} 0 q-7 -2 -12 2 q-8 -5 -14 0 z" fill="${C.hair}"/>
    <circle cx="${head[0] - G.headR + 3}" cy="${head[1] + 6}" r="4.2" fill="${C.skinDeep}"/>
    <circle cx="${head[0] + 5}" cy="${head[1] + 5}" r="2.5" fill="#3A3A3A"/>
    <circle cx="${head[0] + 12}" cy="${head[1] + 3}" r="2.5" fill="#3A3A3A"/>
    <path d="M${head[0] + 7} ${head[1] + 12} q4.5 4 8.5 -.6" stroke="#3A3A3A" stroke-width="2.2" fill="none" stroke-linecap="round"/>

    <!-- 手臂 -->
    <g>${animT(0, upperD || null, sh)}
      ${bone(sh, elbowRest, 16, C.skin)}
      ${bone(sh, sleeveEnd, 19, C.shirt)}
      <g>${animT(0, foreD || null, elbowRest)}
        ${bone(elbowRest, handRest, 13, C.skin)}
        <circle cx="${elbowRest[0]}" cy="${elbowRest[1]}" r="7.5" fill="${C.skin}"/>
        <circle cx="${handRest[0]}" cy="${handRest[1]}" r="6.5" fill="${C.skin}"/>
      </g>
    </g>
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
