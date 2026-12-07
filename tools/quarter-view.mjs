// 四分之三视角（正面偏 30°）：复用正面视图的姿势表，按 yaw 做深度仿射
// 用法：node tools/quarter-view.mjs → assets/svg3/<id>-quarter.svg

import { writeFileSync, mkdirSync } from 'node:fs';
import { POSES, C, r, ANIM } from './front-view.mjs';

const OUT = new URL('../assets/svg3/', import.meta.url);
const YAW = 30 * Math.PI / 180;          // 镜头向左偏 30°，所以人物露出左侧脸
const KX = 0.86;                          // 侧面看到的脸宽占比
const DEPTH = { far: 0.9, mid: 1, near: 1.1 };  // 近处的胳膊腿略大，拉开前后

// 深度仿射：绕中线 120 做透视压缩，x 越大越靠前（近），x 越小越靠后（远）
const persp = (x, y, near) => {
  const s = 1 + (x - 120) / 120 * 0.18;   // 近大远小
  return [120 + (x - 120) * s, y + (x - 120) * 0];
};
const nearest = (d) => (d > 0.5 ? DEPTH.near : DEPTH.far);

function fig(act) {
  const p = POSES[act];
  if (!p) return null;
  const stand = !!p.stand;
  const hipY = stand ? 168 : 166;
  const shL = [94, stand ? 96 : 98], shR = [146, stand ? 96 : 98];

  // 手、肘按左右深度决定大小
  const off = (side) => (side === 'R' ? 7 : -5);
  const arm = (side) => {
    const src = side === 'L' ? p.L : p.R;
    const sx = side === 'L' ? -1 : 1;
    const o = off(side);
    const sh = side === 'L' ? shL : shR;
    const e0 = [src.e[0] + o, src.e[1]], h0 = [src.h[0] + o, src.h[1]];
    const e1 = [e0[0] + p.mv[0] * sx * 0.45, e0[1] + p.mv[1] * 0.45];
    const h1 = [h0[0] + p.mv[0] * sx, h0[1] + p.mv[1]];
    const w = nearest(h0[0]);
    const d0 = `M${r(sh[0])} ${r(sh[1])}L${r(e0[0])} ${r(e0[1])}L${r(h0[0])} ${r(h0[1])}`;
    const d1 = `M${r(sh[0])} ${r(sh[1])}L${r(e1[0])} ${r(e1[1])}L${r(h1[0])} ${r(h1[1])}`;
    return `<g>
      <circle cx="${sh[0]}" cy="${sh[1]}" r="13.2" fill="${C.shirt}"/>
      <path d="${d0}" fill="none" stroke="${C.skinDeep}" stroke-width="${23 * w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".4">${ANIM(d0, d1)}</path>
      <path d="${d0}" fill="none" stroke="${C.skin}" stroke-width="${20 * w}" stroke-linecap="round" stroke-linejoin="round">${ANIM(d0, d1)}</path>
      <circle cx="${h0[0]}" cy="${h0[1]}" r="${7.8 * w}" fill="${C.skin}" stroke="${C.skinDeep}" stroke-width="1.5" stroke-opacity=".3">
        <animate attributeName="cx" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1" values="${h0[0]};${h1[0]};${h1[0]};${h0[0]}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>
        <animate attributeName="cy" dur="2.6s" repeatCount="indefinite" keyTimes="0;.42;.58;1" values="${h0[1]};${h1[1]};${h1[1]};${h0[1]}" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1;.35 0 .25 1"/>
      </circle>
    </g>`;
  };

  const leg = (sx) => {
    const x = 120 + sx * 22 + (sx > 0 ? 6 : -4);
    const knee = [x - sx * 2, stand ? 196 : 190], ankle = [x - sx * 2, stand ? 214 : 208];
    const w = nearest(sx);
    // 近侧的脚稍向前，脚尖朝右；远侧被身体挡住一半
    const fwd = sx > 0 ? 16 : -2;
    return `<g>
      <line x1="${r(x)}" y1="${hipY}" x2="${r(knee[0])}" y2="${r(knee[1])}" stroke="${C.skin}" stroke-width="${27 * w}" stroke-linecap="round"/>
      <circle cx="${r(knee[0])}" cy="${r(knee[1])}" r="${10.5 * w}" fill="${C.skin}"/>
      <line x1="${r(knee[0])}" y1="${r(knee[1])}" x2="${r(ankle[0])}" y2="${r(ankle[1])}" stroke="${C.skin}" stroke-width="${21 * w}" stroke-linecap="round"/>
      <ellipse cx="${r(ankle[0] + fwd * 0.5)}" cy="${r(ankle[1] + 8)}" rx="${12.5 * w}" ry="6.2" fill="${C.shoe}"/>
      <path d="M${r(ankle[0] + fwd * 0.5 - 12)} ${r(ankle[1] + 9.4)} q12 4 24 0" fill="none" stroke="${C.sole}" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;
  };

  // 躯干：中线向左偏 2.5，宽收窄到 0.86；左肩更靠近镜头
  const torso = `M96 96 Q96 88 105 88 L134 88 Q143 88 143 96 L144 148 Q144 164 129 164 L112 164 Q97 164 96 148 Z`;
  const shorts = stand ? '' : `<rect x="93" y="148" width="55" height="26" rx="12" fill="${C.shorts}"/>
    <path d="M95 150 Q120 155 146 150" fill="none" stroke="#55624F" stroke-width="2.2"/>`;

  // 头：椭圆（横向压缩）+ 向左偏 4，露出左脸；远侧耳朵更容易看到
  const HX = 116;
  const head = `<ellipse cx="${HX}" cy="62" rx="${r(22 * 0.94)}" ry="22" fill="${C.skin}"/>
    <ellipse cx="${r(HX - 7)}" cy="55" rx="11" ry="12" fill="${C.skinHi}" opacity=".35"/>
    <circle cx="94" cy="64.5" r="4" fill="${C.skin}"/>`;
  const hair = `<path d="M${r(HX - 21)} 62 a${r(21)} 22 0 0 1 ${r(42)} 0 q-4 -12 -21 -12.5 q-17 .5 -21 12.5 z" fill="${C.hair}"/>
    <path d="M${r(HX - 21)} 62 q-2 5 1 8 l2 -9 z" fill="${C.hair}"/>`;
  // 五官整体往左挪（脸朝着镜头左侧），远侧眼睛略窄
  const face = `
    <path d="M104 57 q3.2 -2.6 6.4 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    <path d="M118 57 q3.2 -2.6 6.4 0" stroke="#3A3A3A" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    <ellipse cx="107.4" cy="63.4" rx="2.7" ry="2.6" fill="#3A3A3A"/><ellipse cx="121.4" cy="63.4" rx="2.3" ry="2.6" fill="#3A3A3A"/>
    <circle cx="108.3" cy="62.4" r=".9" fill="#fff"/><circle cx="122.1" cy="62.4" r=".9" fill="#fff"/>
    <ellipse cx="99.5" cy="70" rx="4" ry="2.6" fill="#F3A99A" opacity=".5"/>
    <ellipse cx="129" cy="70" rx="3.6" ry="2.6" fill="#F3A99A" opacity=".45"/>
    <path d="M110 72 q4.6 4 9.2 0" stroke="#C4675A" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;

  // 椅背：左侧露出一点侧面厚度
  const chairBack = `<rect x="84" y="108" width="72" height="54" rx="14" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    <path d="M84 122 q-8 3 -8 12 l0 15 q0 9 8 11 z" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>`;
  const seat = `<rect x="68" y="${stand ? 164 : 162}" width="104" height="14" rx="7" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    <path d="M68 ${stand ? 164 : 162} l-8 4 l0 6 l8 6 z" fill="${C.chair}" stroke="${C.chairLine}" stroke-width="2"/>
    <rect x="76" y="${stand ? 169 : 167}" width="88" height="5" rx="2.5" fill="${C.chairHi}"/>`;
  const chairLegs = [[80, 176], [162, 176], [92, 176], [150, 176]].map(([x, y], i) => {
    const far = i < 2;
    return `<line x1="${x}" y1="${y}" x2="${x + (far ? -2 : 2)}" y2="212" stroke="${far ? '#B9C4CC' : C.chairLine}" stroke-width="7" stroke-linecap="round"/>`;
  }).join('');

  const bandOne = (side) => {
    const src = side === 'L' ? p.L : p.R;
    const sx = side === 'L' ? -1 : 1;
    const a = p.anchor;
    const o = off(side);
    const H0 = [src.h[0] + o, src.h[1]];
    const w = nearest(src.h[0]);
    const ghost = p.behind ? 0.34 : 1;
    const mk = (h) => {
      const e = a;
      const mx = (h[0] + e[0]) / 2 + (p.side ? 18 * sx : 0);
      const my = (h[1] + e[1]) / 2 + (p.behind ? -8 : 12);
      return `M${r(h[0])} ${r(h[1])}Q${r(mx)} ${r(my)} ${r(e[0])} ${r(e[1])}`;
    };
    const d0 = mk(H0), d1 = mk([H0[0] + p.mv[0] * sx, H0[1] + p.mv[1]]);
    const an = ANIM(d0, d1);
    return `<path d="${d0}" fill="none" stroke="${C.bandDeep}" opacity="${ghost}" stroke-width="${7.2 * w}" stroke-linecap="round">${an}</path>
      <path d="${d0}" fill="none" opacity="${ghost}" stroke="${C.band}" stroke-width="${4.2 * w}" stroke-linecap="round">${an}</path>`;
  };
  const band = bandOne('L') + bandOne('R');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 28 168 196" class="figure2" data-action="${act}" data-view="quarter">
  <ellipse cx="118" cy="216" rx="58" ry="6.5" fill="${C.shadow}"/>
  ${stand ? '' : chairBack}${stand ? '' : chairLegs}
  ${stand ? '' : seat}
  ${leg(-1)}${leg(1)}
  ${shorts}
  <path d="${torso}" fill="${C.shirt}"/>
  ${band}
  <path d="M96 96 Q96 88 105 88 L106.5 88 Q104 120 104.6 148 L104.6 164 L112 164 Q97 164 96 148 Z" fill="${C.shirtDeep}" opacity=".45"/>
  <path d="M114 96 Q112 128 113 162" fill="none" stroke="${C.shirtDeep}" stroke-width="4.5" opacity=".22" stroke-linecap="round"/>
  <rect x="${r(HX - 7)}" y="80" width="15" height="14" fill="${C.skin}"/>
  ${head}${hair}${face}
  ${arm('L')}${arm('R')}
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