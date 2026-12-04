// 三视图：一套 3D 关节 → 正面(3/4) / 侧面 / 背面 三张平面 SVG。
// 风格沿用平面插画（粗线圆头 + 平涂），不画光影。
// 用法：node tools/three-view.mjs → assets/svg3/<id>-<view>.svg

import { writeFileSync, mkdirSync } from 'node:fs';
import { ACTIONS } from '../lib/actions.mjs';

const OUT = new URL('../assets/svg3/', import.meta.url);
const D2R = Math.PI / 180;
const C = {
  skin: '#FFD3AE', skinDeep: '#EFB58A', shirt: '#C3D6E4', shirtDeep: '#8FAEC4',
  shorts: '#3E4A3D', hair: '#3A3A3A', shoe: '#454545', sole: '#EDEDED',
  chair: '#E9EEF2', chairLine: '#C9D3DB', band: '#7FB33A', bandDeep: '#5E8C27'
};
const r1 = (n) => Math.round(n * 10) / 10;

// 骨架（cm，座面 y=0）。chibi 比例：头占全身约 1/3.4
const RIG = {
  hip: [0, 0, -3.4], shoulder: [0, 12.2, 0], head: [0, 18.6, 1.5], headR: 6.7,
  knee: [3.2, 0, 7.2], ankle: [3.4, -8.2, 8.0], toe: [3.4, -9.4, 10.6]
};
const CHAIR = { w: 13, d: 11, backH: 9.4 };

// 手臂：右臂的静止/峰值（左臂镜像）
const POSE = {
  'seated-press': { anchor: [0, 9, -9], rest: { elb: [6.6, 8.4, 0.4], hand: [6.2, 8.8, 6] }, peak: { elb: [5.8, 8.8, 3.4], hand: [4.4, 8.8, 10] } },
  'seated-row': { anchor: [0, 0, 15], rest: { elb: [6.2, 7.4, 7], hand: [9, 6.4, 12] }, peak: { elb: [5, 7.8, 1], hand: [6, 6.6, 4] } },
  'seated-crunch': { anchor: [0, 0, 15], rest: { elb: [6.2, 9.6, 4.4], hand: [4, 11.6, 1.6] }, peak: { elb: [6.2, 9.6, 4.4], hand: [4, 11.6, 1.6] }, torso: [-3, 12] },
  'seated-fly': { anchor: [0, 9, -8], rest: { elb: [9.6, 8.2, 1], hand: [13.6, 7.6, 3] }, peak: { elb: [8.4, 8.2, 4], hand: [2.4, 8.2, 8] } },
  'straight-pulldown': { anchor: [0, 16, -5], rest: { elb: [6.4, 13.4, 2], hand: [7, 15, 4] }, peak: { elb: [5.4, 8.4, 1], hand: [6, 6, 2] } },
  'shoulder-press': { stand: true, anchor: [0, -22, 4], rest: { elb: [6.6, 11.4, 2], hand: [7.4, 13.6, 1] }, peak: { elb: [5.4, 14.6, 0], hand: [4.6, 18, -0.6] } },
  'lateral-raise': { stand: true, anchor: [0, -22, 4], rest: { elb: [5.2, 8.6, 0], hand: [5.6, 4.6, 0] }, peak: { elb: [9.4, 11.4, 0], hand: [14, 15.6, 0] } },
  'external-rotation': { anchor: [0, 1, 10], rest: { elb: [6.6, 7.6, 3], hand: [4.2, 9, 8] }, peak: { elb: [6.6, 7.6, 3], hand: [8.8, 9, 6.6] } },
  'seated-curl': { anchor: [0, 0, 14], rest: { elb: [6, 6.4, 1], hand: [6.4, 1.6, 4] }, peak: { elb: [6, 6.4, 1], hand: [5.6, 8.4, 3] } },
  'seated-triceps': { anchor: [0, 3, -6], rest: { elb: [5.8, 12, 0.6], hand: [3.4, 15.4, -3] }, peak: { elb: [5.8, 12, 0.6], hand: [4.2, 18, -4.6] } },
  'seated-antirotation': { anchor: [11, 6, -1], rest: { elb: [6.4, 7.6, 3], hand: [4, 8, 7] }, peak: { elb: [6.4, 7.6, 3], hand: [1.6, 8.6, 6] } },
  'chest-opener': { anchor: [0, -2, -14], rest: { elb: [5.6, 7, -4], hand: [4, 4.4, -8] }, peak: { elb: [7.6, 9, -5], hand: [6, 6.4, -10] } }
};

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

function scene(action, p, t, opts) {
  const stand = !!p.stand;
  const torso = p.torso ? p.torso[0] + (p.torso[1] - p.torso[0]) * t : 0;
  const c = Math.cos(torso * D2R), s = Math.sin(torso * D2R);
  const tp = (v) => {
    const d = [v[0] - RIG.hip[0], v[1] - RIG.hip[1], v[2] - RIG.hip[2]];
    return [d[0], d[1] * c - d[2] * s + RIG.hip[1], d[1] * s + d[2] * c + RIG.hip[2]];
  };
  const hip = RIG.hip;
  const sh = tp(RIG.shoulder);
  const hd = tp(RIG.head);
  const elb = lerp3(p.rest.elb, p.peak.elb, t);
  const hand = lerp3(p.rest.hand, p.peak.hand, t);
  const arm = (sx) => {
    const m = (v) => tp([v[0] * sx, v[1], v[2]]);
    return { elb: m(elb), hand: m(hand) };
  };
  const legs = stand
    ? { knee: [5, 40 - 33, 1], ankle: [5, 40 - 66, 1], toe: [5, 40 - 68, 13] }
    : { knee: RIG.knee, ankle: RIG.ankle, toe: RIG.toe };
  return { hip, sh, hd, headR: RIG.headR, armL: arm(-1), armR: arm(1), legs, anchor: p.anchor, torso, stand };
}

// 正交投影
function makeCam(yaw, pitch, zoom, cx, cy) {
  const y = yaw * D2R, p = pitch * D2R;
  const cyaw = Math.cos(y), syaw = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
  return {
    zoom,
    P(v) {
      const rx = v[0] * cyaw + v[2] * syaw;
      const rz = -v[0] * syaw + v[2] * cyaw;
      return { x: cx + rx * zoom, y: cy - (v[1] * cp - rz * sp) * zoom, z: rz };
    },
    p2(v) { const q = this.P(v); return [q.x, q.y]; }
  };
}

const round = (n) => Math.round(n * 10) / 10;

// 凸包（投影后的点集 → 轮廓）
function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of P) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  const upper = [];
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
const polyStr = (pts) => pts.map((q) => `${round(q[0])},${round(q[1])}`).join(' ');

// 胶囊：两圆 + 外壳
function capsule(cam, a, b, ra, rb, color, extra = '') {
  const A = cam.p2(a), B = cam.p2(b);
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const th = -Math.PI / 2 + (Math.PI * i) / 18;
    pts.push([A[0] + Math.cos(th) * nx * ra + Math.sin(th) * (dx / L) * ra, A[1] + Math.cos(th) * ny * ra + Math.sin(th) * (dy / L) * ra]);
  }
  for (let i = 0; i <= 18; i++) {
    const th = Math.PI / 2 + (Math.PI * i) / 18;
    pts.push([B[0] + Math.cos(th) * nx * rb + Math.sin(th) * (dx / L) * rb, B[1] + Math.cos(th) * ny * rb + Math.sin(th) * (dy / L) * rb]);
  }
  return `<polygon points="${polyStr(hull(pts))}" fill="${color}" ${extra}/>`;
}

function ball(cam, c, r, color) {
  const q = cam.P(c);
  return `<circle cx="${round(q.x)}" cy="${round(q.y)}" r="${round(r * cam.zoom)}" fill="${color}"/>`;
}

function box(cam, cx, cy, cz, w, h, d, color, line) {
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1])
    pts.push(cam.p2([cx + (sx * w) / 2, cy + sy * h, cz + (sz * d) / 2]));
  return `<polygon points="${polyStr(hull(pts))}" fill="${color}" stroke="${line}" stroke-width="1.8"/>`;
}

const VIEWS = [
  { key: 'front', yaw: -30, label: '正面' },

  { key: 'back', yaw: 152, label: '背面' }
];

function build(action) {
  const p = POSE[action.id];
  if (!p) return [];
  return VIEWS.map((V) => {
    const zoom = 6.4, cx = 120, cy = 150;
    const cam = makeCam(V.yaw, 6, zoom, cx, cy);
    const F = [0, 0.5, 1].map((t) => scene(action, p, t));
    const s = F[0];
    const facing = Math.cos(V.yaw * D2R);

    // 近端/远端
    const shL = cam.P(s.armL.elb).z, shR = cam.P(s.armR.elb).z;
    const arms = [{ n: 'L', ...s.armL, z: shL }, { n: 'R', ...s.armR, z: shR }].sort((a, b) => a.z - b.z);

    const torsoPts = () => {
      const rings = [[1.6, 9.3], [10, 8.7], [20, 9.9], [30, 10.9], [36.5, 10.6], [39.5, 7.2]];
      const pts = [];
      for (const [y, rx] of rings) for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        pts.push(s.sh[0] + Math.cos(a) * rx * 0.42, 0);
      }
      return pts;
    };

    // 躯干：用「肩宽 + 髋宽」的放样轮廓（投影后凸包）
    const torsoRing = (y, rx, rz) => {
      const out = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        out.push(cam.p2([s.sh[0] + Math.cos(a) * rx, y, s.sh[2] + Math.sin(a) * rz]));
      }
      return out;
    };
    const rings = [
      [1.0, 7.2, 6.2], [4.0, 7.4, 6.2], [7.0, 7.9, 6.4], [9.6, 8.2, 6.4], [11.4, 7.4, 5.6], [12.3, 5.2, 4.4]
    ];
    const torPts = [];
    for (const [y, rx, rz] of rings) torPts.push(...torsoRing(y, rx, rz));
    const torPoly = polyStr(hull(torPts));

    const seg = (a, b, ra, rb, col) => capsule(cam, a, b, ra, rb, col);

    const armSVG = (arm) => {
      const shp = s.sh, e = arm.elb, h = arm.hand;
      const upper = seg(add(shp, [arm.n === 'L' ? -1.6 : 1.6, 0.6, 0]), e, 3.1, 2.7, C.skin);
      const sleeve = seg(add(shp, [arm.n === 'L' ? -1.4 : 1.4, 0.8, 0]), lerp3(shp, e, 0.42), 3.5, 3.3, C.shirt);
      const fore = seg(e, h, 2.6, 2.2, C.skin);
      return `${upper}${sleeve}${fore}${ball(cam, h, 2.2, C.skin)}`;
    };

    const legOne = (sx) => {
      const m = (v) => [v[0] * sx, v[1], v[2]];
      const hip = m([3.2, 1.5, -1]);
      const kn = m(s.legs.knee), an = m(s.legs.ankle), to = m(s.legs.toe);
      return `${seg(hip, kn, 4.2, 3.6, C.skin)}${ball(cam, kn, 3.6, C.skin)}${seg(kn, an, 3.2, 2.8, C.skin)}
        ${seg(add(an, [0, 0.6, -0.6]), add(to, [0, 0.4, -1.6]), 2.6, 2.4, C.shoe)}`;
    };

    const chair = p.stand ? '' : `
      ${box(cam, 0, -0.6, -5.2, 13, 9.4, 2.4, C.chair, C.chairLine)}
      ${box(cam, 0, -1.4, 0.2, 13.4, 1.5, 11.6, C.chair, C.chairLine)}
      ${[[-5.9, -4.8], [5.9, -4.8], [5.9, 4.8], [-5.9, 4.8]].map(([x, z]) =>
        `<line x1="${round(cam.P([x, -2, z]).x)}" y1="${round(cam.P([x, -2, z]).y)}" x2="${round(cam.P([x, -9.6, z]).x)}" y2="${round(cam.P([x, -9.6, z]).y)}" stroke="${C.chairLine}" stroke-width="${round(3.4 * zoom / 6.4)}" stroke-linecap="round"/>`).join('')}`;

    const shorts = p.stand
      ? seg([0, 0.6, -1.4], [0, -2.2, -1.6], 5.6, 5.2, C.shorts)
      : `${seg([0, 0.6, -1.4], [0, 0.2, 2.6], 6.4, 6.0, C.shorts)}`;

    const hq = cam.P(s.hd);
    const HR = s.headR * zoom * 1.06;
    const faceSVG = facing > 0.35
      ? `<circle cx="${round(hq.x - HR * 0.34)}" cy="${round(hq.y + 1)}" r="${round(HR * 0.12)}" fill="#3A3A3A"/>
         <circle cx="${round(hq.x + HR * 0.34)}" cy="${round(hq.y + 1)}" r="${round(HR * 0.12)}" fill="#3A3A3A"/>
         <path d="M${round(hq.x - HR * 0.16)} ${round(hq.y + HR * 0.42)} q${round(HR * 0.16)} ${round(HR * 0.14)} ${round(HR * 0.32)} 0" stroke="#3A3A3A" stroke-width="${round(HR * 0.06)}" fill="none" stroke-linecap="round"/>`
      : '';
    const hairSVG = facing > 0.35
      ? `<path d="M${round(hq.x - HR)} ${round(hq.y - HR * 0.1)} a${round(HR)} ${round(HR)} 0 0 1 ${round(HR * 2)} 0 q-${round(HR * 0.3)} ${round(-HR * 0.1)} -${round(HR * 0.55)} ${round(HR * 0.06)} q-${round(HR * 0.35)} ${round(-HR * 0.2)} -${round(HR * 0.9)} ${round(HR * 0.03)} z" fill="${C.hair}"/>`
      : `<circle cx="${round(hq.x)}" cy="${round(hq.y)}" r="${round(HR)}" fill="${C.hair}"/>`;

    const aP = cam.p2(s.anchor);
    const hP = cam.p2(arms[1].hand);
    const bx = (aP[0] + hP[0]) / 2, by = (aP[1] + hP[1]) / 2;
    const dx = hP[0] - aP[0], dy = hP[1] - aP[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L, B = 14 * zoom / 6.4;
    const bandD = `M${round(aP[0])} ${round(aP[1])}Q${round(bx + nx * B)} ${round(by + ny * B)} ${round(hP[0])} ${round(hP[1])}`;

    const inner = `
      ${chair}
      ${legOne(-1)}${legOne(1)}
      ${arms[0].z < 0 ? armSVG(arms[0]) : ''}
      ${shorts}
      <polygon points="${torPoly}" fill="${C.shirt}"/>
      ${arms[0].z >= 0 ? armSVG(arms[0]) : ''}
      ${ball(cam, s.hd, s.headR, C.skin)}
      ${hairSVG}${faceSVG}
      ${arms[1].z >= 0 && arms[0].z < 0 ? armSVG(arms[1]) : ''}
      <g fill="none" stroke-linecap="round">
        <path d="${bandD}" stroke="${C.bandDeep}" stroke-width="${round(7 * zoom / 6.4)}"/>
        <path d="${bandD}" stroke="${C.band}" stroke-width="${round(4.4 * zoom / 6.4)}"/>
      </g>
      <circle cx="${round(aP[0])}" cy="${round(aP[1])}" r="${round(2.4 * zoom / 6.4)}" fill="none" stroke="${C.bandDeep}" stroke-width="${round(1.8 * zoom / 6.4)}"/>`;

    const xs = [], ys = [];
    const push = (q) => { xs.push(q.x); ys.push(q.y); };
    for (const fr of F) {
      [fr.sh, fr.hd, fr.hip, fr.armL.elb, fr.armL.hand, fr.armR.elb, fr.armR.hand, fr.anchor].forEach((v) => push(cam.P(v)));
      for (const sx of [-1, 1]) for (const v of [fr.legs.knee, fr.legs.ankle, fr.legs.toe]) push(cam.P([v[0] * sx, v[1], v[2]]));
    }
    if (!p.stand) for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1])
      push(cam.P([sx * 6.5, sy ? 8.8 : -1.6, sz * -4.4]));
    const pad = 6;
    const vb = `${r1(Math.min(...xs) - pad)} ${r1(Math.min(...ys) - pad)} ${r1(Math.max(...xs) - Math.min(...xs) + pad * 2)} ${r1(Math.max(...ys) - Math.min(...ys) + pad * 2)}`;
    return { view: V.key, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" class="figure3d" data-action="${action.id}" data-view="${V.key}">${inner}</svg>` };
  });
}

mkdirSync(OUT, { recursive: true });
let n = 0;
for (const a of ACTIONS) {
  for (const { view, svg } of build(a)) {
    writeFileSync(new URL(`${a.id}-${view}.svg`, OUT), svg);
    n++;
  }
}
console.log('✓ 生成', n, '张');
