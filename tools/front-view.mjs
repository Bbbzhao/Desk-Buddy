// 正面 / 背面视图：静态身体 + 三帧循环的手臂与弹力带
// 用法：node tools/front-view.mjs → assets/svg3/<id>-front.svg / -back.svg

import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const OUT = new URL('../assets/svg3/', import.meta.url);
export const C = {
  skin: '#FFD3AE', skinHi: '#FFE3C8', skinDeep: '#EFB58A',
  shirt: '#C3D6E4', shirtDeep: '#8FAEC4', shirtLine: '#A7C0D3',
  shorts: '#3E4A3D', hair: '#3A3A3A', shoe: '#454545', sole: '#EFEFEF',
  chair: '#E9EEF2', chairLine: '#C9D3DB', chairHi: '#F2F6F9',
  band: '#7FB33A', bandDeep: '#5E8C27', bandHi: '#A6D96A',
  shadow: '#EDEFEA'
};
export const r = (n) => Math.round(n * 10) / 10;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// mv：峰值时手相对静止位置移动多少（左臂自动镜像）
export const POSES = {
  'seated-press':      { L: { e: [74, 120], h: [64, 106] },  R: { e: [166, 120], h: [176, 106] }, anchor: [120, 116], mv: [-24, -6], behind: 1 },
  'seated-row':        { L: { e: [76, 128], h: [64, 140] },  R: { e: [164, 128], h: [176, 140] }, anchor: [120, 150], mv: [-22, -10] },
  'seated-crunch':     { L: { e: [80, 112], h: [100, 96] },  R: { e: [160, 112], h: [140, 96] },  anchor: [120, 150], mv: [0, 8], behind: 1 },
  'seated-fly':        { L: { e: [72, 118], h: [46, 100] },  R: { e: [168, 118], h: [194, 100] }, anchor: [120, 116], mv: [-50, 4], behind: 1 },
  'straight-pulldown': { L: { e: [80, 108], h: [80, 54] },   R: { e: [160, 108], h: [160, 54] },  anchor: [120, 60],  mv: [-14, 30] },
  'shoulder-press':    { L: { e: [84, 100], h: [78, 56] },   R: { e: [156, 100], h: [162, 56] },  anchor: [120, 150], mv: [8, -16], stand: 1 },
  'lateral-raise':     { L: { e: [72, 120], h: [58, 134] },  R: { e: [168, 120], h: [182, 134] }, anchor: [120, 150], mv: [-2, -34], stand: 1 },
  'external-rotation': { L: { e: [78, 124], h: [70, 132] },  R: { e: [162, 124], h: [170, 132] }, anchor: [120, 126], mv: [14, -8] },
  'seated-curl':       { L: { e: [78, 130], h: [76, 150] },  R: { e: [162, 130], h: [164, 150] }, anchor: [120, 156], mv: [4, -26] },
  'seated-triceps':    { L: { e: [80, 108], h: [88, 92] },   R: { e: [160, 108], h: [152, 92] },  anchor: [120, 120], mv: [4, -12], behind: 1 },
  'seated-antirotation': { L: { e: [88, 122], h: [96, 124] }, R: { e: [152, 122], h: [144, 124] }, anchor: [186, 126], mv: [6, -4] },
  'chest-opener':      { L: { e: [74, 118], h: [66, 128] },  R: { e: [166, 118], h: [174, 128] }, anchor: [120, 124], mv: [6, -16], behind: 1 },
  'w-pulldown':        { L: { e: [78, 96],  h: [68, 56] },   R: { e: [162, 96],  h: [172, 56] },  anchor: [120, 160], mv: [-10, 34] }
};

// 圆头粗线：统一成一条 path，方便逐帧改 d
function capPath(a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const a1 = [a[0] + nx * ra, a[1] + ny * ra], b1 = [b[0] + nx * rb, b[1] + ny * rb];
  const b2 = [b[0] - nx * rb, b[1] - ny * rb], a2 = [a[0] - nx * ra, a[1] - ny * ra];
  return `M${r(a1[0])} ${r(a1[1])}L${r(b1[0])} ${r(b1[1])}A${r(rb)} ${r(rb)} 0 0 1 ${r(b2[0])} ${r(b2[1])}L${r(a2[0])} ${r(a2[1])}A${r(ra)} ${r(ra)} 0 0 1 ${r(a1[0])} ${r(a1[1])}Z`;
}
export const ANIM = (d0, d1) => `<animate attributeName="d" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1"
    values="${d0};${d1};${d1};${d0}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>`;

function figure(act, view) {
  const p = POSES[act];
  if (!p) return null;
  const back = view === 'back';
  const stand = !!p.stand;
  const shL = [94, stand ? 96 : 98], shR = [146, stand ? 96 : 98];
  const hipY = stand ? 168 : 166;

  const arm = (side) => {
    const src = side === 'L' ? p.L : p.R;
    const sx = side === 'L' ? -1 : 1;
    const sh = side === 'L' ? shL : shR;
    const e0 = src.e, h0 = src.h;
    const e1 = [e0[0] + p.mv[0] * sx * 0.45, e0[1] + p.mv[1] * 0.45];
    const h1 = [h0[0] + p.mv[0] * sx, h0[1] + p.mv[1]];
    const d0 = `M${r(sh[0])} ${r(sh[1])}L${r(e0[0])} ${r(e0[1])}L${r(h0[0])} ${r(h0[1])}`;
    const d1 = `M${r(sh[0])} ${r(sh[1])}L${r(e1[0])} ${r(e1[1])}L${r(h1[0])} ${r(h1[1])}`;
    return `<g>
      <circle cx="${sh[0]}" cy="${sh[1]}" r="13.2" fill="${C.shirt}"/>
      <path d="${d0}" fill="none" stroke="${C.skinDeep}" stroke-width="23" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".4">${ANIM(d0, d1)}</path>
      <path d="${d0}" fill="none" stroke="${C.skin}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round">${ANIM(d0, d1)}</path>
      <circle cx="${h0[0]}" cy="${h0[1]}" r="7.8" fill="${C.skin}" stroke="${C.skinDeep}" stroke-width="1.5" stroke-opacity=".3">
        <animate attributeName="cx" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1" values="${h0[0]};${h1[0]};${h1[0]};${h0[0]}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>
        <animate attributeName="cy" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1" values="${h0[1]};${h1[1]};${h1[1]};${h0[1]}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>
      </circle>
    </g>`;
  };

  const leg = (sx) => {
    const x = 120 + sx * 22;
    const knee = [x - sx * 2, stand ? 196 : 190], ankle = [x - sx * 2, stand ? 214 : 208];
    const kneeY = knee[1], ankY = ankle[1];
    return `<g>
      <line x1="${r(x)}" y1="${hipY}" x2="${r(knee[0])}" y2="${r(kneeY)}" stroke="${C.skin}" stroke-width="27" stroke-linecap="round"/>
      <circle cx="${r(knee[0])}" cy="${r(kneeY)}" r="10.5" fill="${C.skin}"/>
      <line x1="${r(knee[0])}" y1="${r(kneeY)}" x2="${r(ankle[0])}" y2="${r(ankY)}" stroke="${C.skin}" stroke-width="21" stroke-linecap="round"/>
      <ellipse cx="${r(ankle[0])}" cy="${r(ankY + 8)}" rx="12.5" ry="6.2" fill="${C.shoe}"/>
      <path d="M${r(ankle[0] - 12)} ${r(ankY + 9.4)} q12 4 24 0" fill="none" stroke="${C.sole}" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;
  };

  const torso = `M94 96 Q94 88 104 88 L136 88 Q146 88 146 96 L148 148 Q148 164 130 164 L110 164 Q92 164 92 148 Z`;
  const shorts = stand ? '' : `<rect x="90" y="148" width="60" height="26" rx="12" fill="${C.shorts}"/>
    <path d="M92 150 Q120 155 148 150" fill="none" stroke="#55624F" stroke-width="2.2"/>`;

  const head = `<circle cx="120" cy="62" r="22" fill="${C.skin}"/>
    <circle cx="113" cy="55" r="12" fill="${C.skinHi}" opacity=".35"/>
    <circle cx="97.5" cy="64" r="4" fill="${C.skin}"/><circle cx="142.5" cy="64" r="4" fill="${C.skin}"/>`;
  const hair = back
    ? `<path d="M98 62 a22 22 0 0 1 44 0 q0 9 -5 13 q-17 5 -34 0 q-5 -4 -5 -13 z" fill="${C.hair}"/>`
    : `<path d="M98 62 a22 22 0 0 1 44 0 q-3 -11 -22 -12 q-19 1 -22 12 z" fill="${C.hair}"/>`;
  const face = back ? '' : `
    <path d="M109 57 q3.4 -2.6 6.8 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    <path d="M124 57 q3.4 -2.6 6.8 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    <circle cx="112.6" cy="63.4" r="2.6" fill="#3A3A3A"/><circle cx="127.4" cy="63.4" r="2.6" fill="#3A3A3A"/>
    <circle cx="113.5" cy="62.4" r=".9" fill="#fff"/><circle cx="128.3" cy="62.4" r=".9" fill="#fff"/>
    <ellipse cx="104" cy="70" rx="4.2" ry="2.6" fill="#F3A99A" opacity=".5"/>
    <ellipse cx="136" cy="70" rx="4.2" ry="2.6" fill="#F3A99A" opacity=".5"/>
    <path d="M115 72 q5 4 10 0" stroke="#C4675A" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;

  const chairBack = `<rect x="${back ? 82 : 83}" y="${back ? 98 : 100}" width="${back ? 76 : 74}" height="${back ? 64 : 62}" rx="14" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>`;
  const seat = `<rect x="66" y="${stand ? 164 : 162}" width="108" height="14" rx="7" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    <rect x="74" y="${stand ? 169 : 167}" width="92" height="5" rx="2.5" fill="${C.chairHi}"/>`;
  const chairLegs = [[76, 176], [164, 176], [88, 176], [152, 176]].map(([x, y]) =>
    `<line x1="${x}" y1="${y}" x2="${x}" y2="212" stroke="${C.chairLine}" stroke-width="7" stroke-linecap="round"/>`).join('');

  const bandOne = (side) => {
    const src = side === 'L' ? p.L : p.R;
    const sx = side === 'L' ? -1 : 1;
    const a = p.anchor;
    // behind：带子绕到身后，所以只画到躯干侧边就收住；front：一直画到锚点
    const ghost = p.behind ? 0.3 : 1;   // 绕到背后的带子：画全，但压低透明度
    const mk = (h) => {
      const e = a;
      const mx = (h[0] + e[0]) / 2 + (p.side ? 18 * sx : 0);
      const my = (h[1] + e[1]) / 2 + (p.behind ? -8 : 12);
      return `M${r(h[0])} ${r(h[1])}Q${r(mx)} ${r(my)} ${r(e[0])} ${r(e[1])}`;
    };
    const d0 = mk(src.h), d1 = mk([src.h[0] + p.mv[0] * sx, src.h[1] + p.mv[1]]);
    const an = ANIM(d0, d1);
    return `<path d="${d0}" fill="none" stroke="${C.bandDeep}" opacity="${ghost}" stroke-width="7.2" stroke-linecap="round">${an}</path>
      <path d="${d0}" fill="none" opacity="${ghost}" stroke="${C.band}" stroke-width="4.2" stroke-linecap="round">${an}</path>`;
  };
  const band = bandOne('L') + bandOne('R');

  const bandWrap = band;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 28 168 196" class="figure2" data-action="${act}" data-view="${view}">
  <ellipse cx="120" cy="216" rx="58" ry="6.5" fill="${C.shadow}"/>
  ${stand ? '' : chairBack}${stand ? '' : chairLegs}
  ${stand ? '' : seat}
  ${leg(-1)}${leg(1)}
  ${shorts}
  <path d="${torso}" fill="${C.shirt}"/>
  ${bandWrap}
  <rect x="112" y="80" width="16" height="14" fill="${C.skin}"/>
  ${head}${hair}${face}
  ${arm('L')}${arm('R')}
</svg>`;
}


function checkOverlap(id, p) {
  const over = [];
  for (const [tag, mvk] of [['rest', [0, 0]], ['peak', p.mv]]) {
    const L = [p.L.h[0] + mvk[0] * -1, p.L.h[1] + mvk[1]];
    const R = [p.R.h[0] + mvk[0] * 1, p.R.h[1] + mvk[1]];
    const d = Math.hypot(L[0] - R[0], L[1] - R[1]);
    if (d < 36) over.push(`${tag} 双手距离 ${d.toFixed(1)}`);
    for (const [nm, q] of [['L', L], ['R', R]]) {
      const dh = Math.hypot(q[0] - 120, q[1] - 62);
      if (dh < 33) over.push(`${tag} ${nm} 手压脸 ${dh.toFixed(1)}`);
    }
  }
  return over;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(OUT, { recursive: true });
  let n = 0;
  for (const id of Object.keys(POSES)) {
    const bad = checkOverlap(id, POSES[id]);
    if (bad.length) console.warn('  !', id, bad.join(' / '));
    for (const v of ['front', 'back']) {
      writeFileSync(new URL(`${id}-${v}.svg`, OUT), figure(id, v));
      n++;
    }
  }
  console.log('✓ 正面/背面（带循环）', n, '张');
}
