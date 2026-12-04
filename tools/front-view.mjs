// 正面 / 背面视图（2D 手绘风格，和侧面视图同一套颜色与粗线）
// 用法：node tools/front-view.mjs → assets/svg3/<id>-front.svg / -back.svg
// 手臂用「肩 → 肘 → 手」的二维坐标描述，单位为 240 画布内的像素。

import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../assets/svg3/', import.meta.url);
const C = {
  skin: '#FFD3AE', skinDeep: '#EFB58A', shirt: '#C3D6E4', shirtDeep: '#8FAEC4',
  shorts: '#3E4A3D', hair: '#3A3A3A', shoe: '#454545', sole: '#F2F2F2',
  chair: '#E9EEF2', chairLine: '#C9D3DB', band: '#7FB33A', bandDeep: '#5E8C27'
};
const r = (n) => Math.round(n * 10) / 10;
const BEHIND = new Set(['seated-press', 'seated-fly', 'chest-opener', 'seated-triceps', 'external-rotation']);

// 每个动作：左右手臂的肘/手坐标（相对画布），band 两个端点
const P = {
  'seated-press': { L: { e: [76, 120], h: [66, 116]  }, R: { e: [164, 120], h: [174, 116] }, band: [[58, 104], [182, 104]], stand: 0 , anchor: [120, 96] },
  'seated-row': { L: { e: [74, 132], h: [62, 140]  }, R: { e: [166, 132], h: [178, 140] }, band: [[60, 152], [180, 152]], stand: 0 , anchor: [120, 188] },
  'seated-crunch': { L: { e: [80, 108], h: [96, 84]  }, R: { e: [160, 108], h: [144, 84] }, band: [[62, 150], [178, 150]], stand: 0 , anchor: [120, 188] },
  'seated-fly': { L: { e: [60, 112], h: [44, 104]  }, R: { e: [180, 112], h: [196, 104] }, band: [[44, 100], [196, 100]], stand: 0 , anchor: [120, 96] },
  'straight-pulldown': { L: { e: [88, 104], h: [104, 74]  }, R: { e: [152, 104], h: [136, 74] }, band: [[104, 70], [136, 70]], stand: 0 , anchor: [120, 188] },
  'shoulder-press': { L: { e: [88, 96], h: [96, 66]  }, R: { e: [152, 96], h: [144, 66] }, band: [[96, 60], [144, 60]], stand: 1 , anchor: [120, 240] },
  'lateral-raise': { L: { e: [66, 116], h: [44, 92]  }, R: { e: [174, 116], h: [196, 92] }, band: [[44, 88], [196, 88]], stand: 1 , anchor: [120, 240] },
  'external-rotation': { L: { e: [84, 118], h: [64, 124]  }, R: { e: [156, 118], h: [176, 124] }, band: [[64, 128], [176, 128]], stand: 0 , anchor: [120, 96] },
  'seated-curl': { L: { e: [82, 130], h: [86, 106]  }, R: { e: [158, 130], h: [154, 106] }, band: [[86, 148], [154, 148]], stand: 0 , anchor: [120, 188] },
  'seated-triceps': { L: { e: [76, 106], h: [96, 88]  }, R: { e: [164, 106], h: [144, 88] }, band: [[60, 150], [180, 150]], stand: 0 , anchor: [120, 96] },
  'seated-antirotation': { L: { e: [92, 120], h: [104, 126]  }, R: { e: [148, 120], h: [136, 126] }, band: [[104, 130], [178, 112]], stand: 0 , anchor: [188, 130] },
  'chest-opener': { L: { e: [72, 112], h: [58, 100]  }, R: { e: [168, 112], h: [182, 100] , anchor: [120, 96] }, band: [[58, 96], [182, 96]], stand: 0 }
};

const cap = (a, b, ra, rb, fill) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  return `<polygon points="${r(a[0] + nx * ra)} ${r(a[1] + ny * ra)} ${r(b[0] + nx * rb)} ${r(b[1] + ny * rb)} ${r(b[0] - nx * rb)} ${r(b[1] - ny * rb)} ${r(a[0] - nx * ra)} ${r(a[1] - ny * ra)}" fill="${fill}"/>
  <circle cx="${r(a[0])}" cy="${r(a[1])}" r="${ra}" fill="${fill}"/><circle cx="${r(b[0])}" cy="${r(b[1])}" r="${rb}" fill="${fill}"/>`;
};

function figure(act, view) {
  const p = P[act];
  if (!p) return null;
  const back = view === 'back';
  const shL = [94, 100], shR = [146, 100];
  const hips = [104, 168];
  const stand = !!p.stand;
  const yBase = stand ? 30 : 0;

  const leg = (sx) => {
    const x = 120 + sx * 22;
    return `${cap([x, stand ? 172 : 168], [x - sx * 3, stand ? 200 : 196], 15, 13, C.skin)}
      <circle cx="${r(x - sx * 3)}" cy="${stand ? 200 : 196}" r="10" fill="${C.skin}"/>
      ${cap([x - sx * 3, stand ? 200 : 196], [x - sx * 3, stand ? 222 : 214], 11, 10, C.skin)}
      <ellipse cx="${r(x - sx * 3)}" cy="${stand ? 224 : 216}" rx="12.5" ry="6.2" fill="${C.shoe}"/>
      <path d="M${r(x - sx * 3 - 12)} ${stand ? 225.5 : 217.5} q12 4 24 0" fill="none" stroke="#EFEFEF" stroke-width="2.4" stroke-linecap="round"/>`;
  };

  const arm = (side, c) => {
    const sh = side === 'L' ? shL : shR;
    return `${cap(sh, c.e, 12, 11, C.skin)}
      ${cap(sh, [sh[0] + (c.e[0] - sh[0]) * 0.42, sh[1] + (c.e[1] - sh[1]) * 0.42], 14, 13, C.shirt)}
      ${cap(c.e, c.h, 10, 9, C.skin)}
      <circle cx="${r(c.h[0])}" cy="${r(c.h[1])}" r="9" fill="${C.skin}"/>`;
  };

  const torso = `M94 96 Q94 88 104 88 L136 88 Q146 88 146 96 L148 150 Q148 166 130 166 L110 166 Q92 166 92 150 Z`;
  const shorts = stand ? '' : `<rect x="90" y="150" width="60" height="26" rx="12" fill="${C.shorts}"/>`;

  const head = `<circle cx="120" cy="62" r="22" fill="${C.skin}"/>
  <circle cx="113" cy="55" r="12" fill="#FFE3C8" opacity=".35"/>`;
  const hair = back
    ? `<circle cx="120" cy="60" r="22.5" fill="${C.hair}"/>`
    : `<path d="M98 60 a22 22 0 0 1 44 0 q-4 -10 -22 -10 q-18 0 -22 10 z" fill="${C.hair}"/>`;
  const face = back ? '' : `<circle cx="113" cy="64" r="2.6" fill="#3A3A3A"/><circle cx="127" cy="64" r="2.6" fill="#3A3A3A"/>
    <path d="M109 57 q3.5 -2.6 7 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    <path d="M124 57 q3.5 -2.6 7 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    <ellipse cx="104" cy="70" rx="4.2" ry="2.6" fill="#F3A99A" opacity=".5"/>
    <ellipse cx="136" cy="70" rx="4.2" ry="2.6" fill="#F3A99A" opacity=".5"/>
    <path d="M115 72 q5 4 10 0" stroke="#C4675A" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;

  const chairBack = back
    ? `<rect x="80" y="78" width="80" height="80" rx="15" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>`
    : `<rect x="81" y="80" width="78" height="78" rx="15" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>`;
  const seat = `<rect x="66" y="150" width="108" height="14" rx="7" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
  <rect x="74" y="155" width="92" height="5" rx="2.5" fill="#F2F6F9"/>`;
  const chairLegs = [[76, 164], [164, 164], [88, 164], [152, 164]].map(([x, y]) =>
    `<line x1="${x}" y1="${y}" x2="${x}" y2="218" stroke="${C.chairLine}" stroke-width="7" stroke-linecap="round"/>`).join('');

  const bandBehind = BEHIND.has(act);
  const anchor = p.anchor || [120, 96];
  const bandOne = (h) => {
    const mx = (h[0] + anchor[0]) / 2, my = (h[1] + anchor[1]) / 2;
    const d = `M${r(h[0])} ${r(h[1])} Q${r(mx + (bandBehind ? 0 : -4))} ${r(my + (bandBehind ? -6 : 10))} ${r(anchor[0])} ${r(anchor[1])}`;
    return `<path d="${d}" fill="none" stroke="${C.bandDeep}" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.band}" stroke-width="4.4" stroke-linecap="round"/>`;
  };
  const band = bandOne(p.L.h) + bandOne(p.R.h);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 34 160 200" class="figure2" data-action="${act}" data-view="${view}">
  ${chairBack}${chairLegs}${bandBehind ? band : ''}
  ${leg(-1)}${leg(1)}
  ${seat}
  ${!back ? arm('L', p.L) : ''}
  ${shorts}
  <path d="${torso}" fill="${C.shirt}"/>
  <rect x="112" y="80" width="16" height="14" fill="${C.skin}"/>
  ${head}${hair}${face}
  ${back ? arm('L', p.L) + arm('R', p.R) : arm('R', p.R)}
  ${bandBehind ? '' : band}
</svg>`;
}

mkdirSync(OUT, { recursive: true });
let n = 0;
for (const id of Object.keys(P)) {
  for (const v of ['front', 'back']) {
    writeFileSync(new URL(`${id}-${v}.svg`, OUT), figure(id, v));
    n++;
  }
}
console.log('✓ 正面/背面', n, '张');
