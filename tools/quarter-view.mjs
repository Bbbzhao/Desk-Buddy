// 四分之三视角（身体朝自己的右侧转约 30°）：我们看得到它的左脸、左肩在前、右肩在后。
// 做法：正面视图的姿势表 → 横向压到 0.9 + 近侧肢体左移放大 + 远侧右移缩小压暗 + 椅子画成梯形。
// 只用平涂，不加渐变，避免和正面视图的画法不一致。
// 用法：node tools/quarter-view.mjs → assets/svg3/<id>-quarter.svg

import { writeFileSync, mkdirSync } from 'node:fs';
import { POSES, C, r, ANIM } from './front-view.mjs';

const OUT = new URL('../assets/svg3/', import.meta.url);

const CX = 118;     // 转轴
const K = 0.9;      // 横向压缩
const NEAR_DX = -7; // 近侧（画面左）肢体往外探
const FAR_DX = -6;  // 远侧（画面右）肢体往中线收
const NEAR_S = 1.03;
const FAR_S = 0.9;

const qx = (x) => CX + (x - CX) * K;

function fig(act) {
  const p = POSES[act];
  if (!p) return null;
  const stand = !!p.stand;
  const hipY = stand ? 168 : 166;
  const shBase = [94, stand ? 96 : 98];
  const shBaseR = [146, stand ? 96 : 98];

  const pick = (side) => (side === 'L' ? { depth: 'near', dx: NEAR_DX, s: NEAR_S, sh: shBase } : { depth: 'far', dx: FAR_DX, s: FAR_S, sh: shBaseR });

  const arm = (side) => {
    const { dx, s, sh: sh0, depth } = pick(side);
    const src = side === 'L' ? p.L : p.R;
    const sx = side === 'L' ? -1 : 1;
    const sh = [qx(sh0[0]) + dx, sh0[1]];
    const e0 = [qx(src.e[0]) + dx, src.e[1]];
    const h0 = [qx(src.h[0]) + dx, src.h[1]];
    const mv = [p.mv[0] * sx, p.mv[1]];
    const e1 = [e0[0] + mv[0] * 0.45, e0[1] + mv[1] * 0.45];
    const h1 = [h0[0] + mv[0], h0[1] + mv[1]];
    const d0 = `M${r(sh[0])} ${r(sh[1])}L${r(e0[0])} ${r(e0[1])}L${r(h0[0])} ${r(h0[1])}`;
    const d1 = `M${r(sh[0])} ${r(sh[1])}L${r(e1[0])} ${r(e1[1])}L${r(h1[0])} ${r(h1[1])}`;
    const dim = depth === 'far' ? ' opacity=".8"' : '';
    return `<g${dim}>
      <circle cx="${r(sh[0])}" cy="${r(sh[1])}" r="${r(13.2 * s)}" fill="${C.shirt}"/>
      <path d="${d0}" fill="none" stroke="${C.skinDeep}" stroke-width="${r(19 * s)}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".14">${ANIM(d0, d1)}</path>
      <path d="${d0}" fill="none" stroke="${C.skin}" stroke-width="${r(18 * s)}" stroke-linecap="round" stroke-linejoin="round">${ANIM(d0, d1)}</path>
      <circle cx="${r(h0[0])}" cy="${r(h0[1])}" r="${r(7.6 * s)}" fill="${C.skin}">
        <animate attributeName="cx" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1" values="${r(h0[0])};${r(h1[0])};${r(h1[0])};${r(h0[0])}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>
        <animate attributeName="cy" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1" values="${r(h0[1])};${r(h1[1])};${r(h1[1])};${r(h0[1])}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>
      </circle>
    </g>`;
  };

  const leg = (side) => {
    const dir = side === 'L' ? -1 : 1;
    const { dx, s, depth } = pick(side);
    const x0 = qx(120 + dir * 22) + dx;
    const knee = [x0 - dir * 2, stand ? 196 : 190];
    const ankle = [x0 - dir * 2, stand ? 214 : 208];
    const toeOut = 10;   // 两只脚都朝右前方
    return `<g${depth === 'far' ? ' opacity=".72"' : ''}>
      <line x1="${r(x0)}" y1="${hipY}" x2="${r(knee[0])}" y2="${r(knee[1])}" stroke="${C.skin}" stroke-width="${r(26 * s)}" stroke-linecap="round"/>
      <circle cx="${r(knee[0])}" cy="${r(knee[1])}" r="${r(10 * s)}" fill="${C.skin}"/>
      <line x1="${r(knee[0])}" y1="${r(knee[1])}" x2="${r(ankle[0])}" y2="${r(ankle[1])}" stroke="${C.skin}" stroke-width="${r(20 * s)}" stroke-linecap="round"/>
      <ellipse cx="${r(ankle[0] + toeOut * 0.6)}" cy="${r(ankle[1] + 8)}" rx="${r(13 * s)}" ry="${r(6.2 * s)}" fill="${C.shoe}"/>
      <path d="M${r(ankle[0] + toeOut * 0.6 - 12)} ${r(ankle[1] + 9.6)} q12 4 24 0" fill="none" stroke="${C.sole}" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;
  };

  // 躯干：近（左）侧略鼓，远（右）侧收进去
  const P = ([x, y]) => `${r(qx(x))} ${y}`;
  const torso =
    `M${P([94, 96])} Q${P([94, 88])} ${P([104, 88])} L${P([135, 88])} Q${P([143, 88])} ${P([143, 96])}` +
    ` L${P([141, 148])} Q${P([141, 163])} ${P([128, 164])} L${P([111, 164])} Q${P([95, 163])} ${P([96, 148])} Z`;

  const shorts = stand ? '' : `<rect x="${r(qx(93))}" y="148" width="${r(56 * K)}" height="26" rx="12" fill="${C.shorts}"/>
    <path d="M${r(qx(95))} 150 Q${r(CX)} 155 ${r(qx(147))} 150" fill="none" stroke="#55624F" stroke-width="2.2"/>`;

  // 头：椭圆压窄、脸偏左，右后方露耳朵
  const HX = qx(120) - 2;
  const HRX = 19.2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 28 168 196" class="figure2" data-action="${act}" data-view="quarter">
  <ellipse cx="116" cy="216" rx="56" ry="6.5" fill="${C.shadow}"/>
  ${stand ? '' : `<rect x="${r(qx(82))}" y="108" width="${r(74 * K)}" height="54" rx="13" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    <path d="M${r(qx(82))} 121 q-8 3 -8 12 l0 16 q0 9 8 11 z" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>`}
  ${stand ? '' : `<path d="M${r(qx(68))} ${stand ? 164 : 162} L${r(qx(172))} ${stand ? 164 : 162} L${r(qx(172) + 12)} ${(stand ? 164 : 162) + 14} L${r(qx(68) - 8)} ${(stand ? 164 : 162) + 14} Z" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    <path d="M${r(qx(76))} ${(stand ? 164 : 162) + 4} L${r(qx(164))} ${(stand ? 164 : 162) + 4}" stroke="${C.chairHi}" stroke-width="4" stroke-linecap="round"/>`}
  ${stand ? '' : [[qx(80), 0], [qx(162), 8], [qx(92), 3], [qx(150), 10]].map(([x, dx], i) =>
    `<line x1="${r(x + dx * 0.4)}" y1="176" x2="${r(x + dx)}" y2="212" stroke="${i % 2 === 0 ? '#C3CFD7' : C.chairLine}" stroke-width="${i % 2 === 0 ? 6.4 : 7}" stroke-linecap="round"/>`).join('')}
  ${leg('R')}
  ${arm('R')}
  ${leg('L')}
  ${shorts}
  <path d="${torso}" fill="${C.shirt}"/>
  ${(() => {
    const a = [qx(p.anchor[0]), p.anchor[1]];
    const one = (side) => {
      const { dx, s, depth } = pick(side);
      const sx = side === 'L' ? -1 : 1;
      const src = side === 'L' ? p.L : p.R;
      const h0 = [qx(src.h[0]) + dx, src.h[1]];
      const h1 = [h0[0] + p.mv[0] * sx, h0[1] + p.mv[1]];
      const my = (h0[1] + a[1]) / 2 + (p.behind ? -8 : 12);
      const mx = (h0[0] + a[0]) / 2 + (p.side ? 18 * sx : 0);
      const d0 = `M${r(h0[0])} ${r(h0[1])}Q${r(mx)} ${r(my)} ${r(a[0])} ${r(a[1])}`;
      const d1 = `M${r(h1[0])} ${r(h1[1])}Q${r(mx)} ${r(my)} ${r(a[0])} ${r(a[1])}`;
      const an = ANIM(d0, d1);
      const gh = p.behind ? 0.3 : 1;
      return `<path d="${d0}" fill="none" stroke="${C.bandDeep}" opacity="${gh}" stroke-width="${r(7 * s)}" stroke-linecap="round">${an}</path>
        <path d="${d0}" fill="none" opacity="${gh}" stroke="${C.band}" stroke-width="${r(4.2 * s)}" stroke-linecap="round">${an}</path>`;
    };
    return one('L') + one('R');
  })()}
  <rect x="${r(HX - 6.5)}" y="78" width="13" height="16" fill="${C.skin}"/>
  <ellipse cx="${r(HX)}" cy="62" rx="${r(HRX)}" ry="22" fill="${C.skin}"/>
  <circle cx="${r(HX + HRX - 1)}" cy="64.5" r="4" fill="${C.skin}"/>
  <path d="M${r(HX - 19.2)} 62 a${r(19.2)} 22 0 0 1 ${r(38.4)} 0 q-3 -12 -19.2 -12.6 q-16.2 .6 -19.2 12.6 z" fill="${C.hair}"/>
  <path d="M${r(HX - 19.2)} 62 q-1.4 6 1.6 9 l1.4 -10 z" fill="${C.hair}"/>
  <path d="M${r(HX - 11)} 57 q3 -2.5 6 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
  <path d="M${r(HX + 2.5)} 57 q3 -2.5 6 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
  <ellipse cx="${r(HX - 8)}" cy="63.4" rx="2.8" ry="2.7" fill="#3A3A3A"/>
  <ellipse cx="${r(HX + 5.5)}" cy="63.4" rx="2.2" ry="2.7" fill="#3A3A3A"/>
  <circle cx="${r(HX - 7.2)}" cy="62.4" r=".9" fill="#fff"/><circle cx="${r(HX + 6.2)}" cy="62.4" r=".9" fill="#fff"/>
  <ellipse cx="${r(HX - 14)}" cy="70" rx="4" ry="2.6" fill="#F3A99A" opacity=".5"/>
  <ellipse cx="${r(HX + 12)}" cy="70" rx="3" ry="2.4" fill="#F3A99A" opacity=".42"/>
  <path d="M${r(HX - 4)} 72 q4 4 8 0" stroke="#C4675A" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  ${arm('L')}
</svg>`;
}

mkdirSync(OUT, { recursive: true });
let n = 0;
for (const id of Object.keys(POSES)) {
  const s = fig(id);
  if (!s) continue;
  writeFileSync(new URL(`${id}-quarter.svg`, OUT), s);
  n++;
}
console.log('✓ 四分之三视角', n, '张');