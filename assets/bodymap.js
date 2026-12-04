// 肌群人体图：正面 / 背面两个视图，肌肉按块着色。
// 用法：bodyMapSVG({ view: 'front', colors: { chest: '#FF4B4B' } })
//
// 画法：躯干轮廓 + 四肢（粗线 + 圆头），每个部件各自描边，
// 像纸片人一样一层层叠起来，所以手臂和身体的分界看得见。

export const MUSCLE_NAMES = {
  chest: '胸大肌',
  abs: '腹直肌',
  obliques: '腹斜肌',
  'front-delts': '前束三角肌',
  biceps: '肱二头肌',
  forearms: '前臂',
  quads: '股四头肌',
  shins: '小腿前侧',
  traps: '斜方肌',
  lats: '背阔肌',
  'rear-delts': '后束三角肌',
  triceps: '肱三头肌',
  'lower-back': '下背',
  glutes: '臀大肌',
  hamstrings: '腘绳肌',
  calves: '小腿'
};

const TORSO = 'M77 76 Q100 68 123 76 L127 112 Q123 124 123 136 L126 168 Q125 184 100 186 Q75 184 74 168 L77 136 Q77 124 73 112 Z';

const BASE = [
  { t: 'line', a: [86, 178, 84, 222], w: 30 },
  { t: 'line', a: [114, 178, 116, 222], w: 30 },
  { t: 'line', a: [84, 222, 82, 256], w: 24 },
  { t: 'line', a: [116, 222, 118, 256], w: 24 },
  { t: 'ellipse', a: [80, 264, 13, 7] },
  { t: 'ellipse', a: [120, 264, 13, 7] },
  { t: 'line', a: [74, 84, 66, 128], w: 22 },
  { t: 'line', a: [126, 84, 134, 128], w: 22 },
  { t: 'line', a: [66, 128, 63, 166], w: 18 },
  { t: 'line', a: [134, 128, 137, 166], w: 18 },
  { t: 'circle', a: [63, 171, 8] },
  { t: 'circle', a: [137, 171, 8] },
  { t: 'path', d: TORSO },
  { t: 'line', a: [93, 64, 93, 82], w: 14 },
  { t: 'line', a: [107, 64, 107, 82], w: 14 },
  { t: 'circle', a: [100, 40, 21] },
];

const MUSCLES = {
  front: [
    { s: 'chest', t: 'rr', a: [78, 88, 44, 26, 13] },
    { s: 'abs', t: 'rr', a: [89, 118, 10, 11, 4] },
    { s: 'abs', t: 'rr', a: [101, 118, 10, 11, 4] },
    { s: 'abs', t: 'rr', a: [89, 131, 10, 11, 4] },
    { s: 'abs', t: 'rr', a: [101, 131, 10, 11, 4] },
    { s: 'abs', t: 'rr', a: [89, 144, 10, 10, 4] },
    { s: 'abs', t: 'rr', a: [101, 144, 10, 10, 4] },
    { s: 'obliques', t: 'ellipse', a: [84, 136, 5, 18] },
    { s: 'obliques', t: 'ellipse', a: [116, 136, 5, 18] },
    { s: 'front-delts', t: 'circle', a: [74, 86, 11] },
    { s: 'front-delts', t: 'circle', a: [126, 86, 11] },
    { s: 'biceps', t: 'ellipse', a: [72, 108, 9, 18] },
    { s: 'biceps', t: 'ellipse', a: [128, 108, 9, 18] },
    { s: 'forearms', t: 'ellipse', a: [65, 150, 7, 18] },
    { s: 'forearms', t: 'ellipse', a: [135, 150, 7, 18] },
    { s: 'quads', t: 'ellipse', a: [85, 198, 12, 22] },
    { s: 'quads', t: 'ellipse', a: [115, 198, 12, 22] },
    { s: 'shins', t: 'ellipse', a: [83, 238, 9, 17] },
    { s: 'shins', t: 'ellipse', a: [117, 238, 9, 17] }
  ],
  back: [
    { s: 'traps', t: 'path', d: 'M87 76 L113 76 L117 92 L100 98 L83 92 Z' },
    { s: 'lats', t: 'ellipse', a: [88, 116, 12, 22] },
    { s: 'lats', t: 'ellipse', a: [112, 116, 12, 22] },
    { s: 'rear-delts', t: 'circle', a: [74, 86, 11] },
    { s: 'rear-delts', t: 'circle', a: [126, 86, 11] },
    { s: 'triceps', t: 'ellipse', a: [72, 108, 9, 18] },
    { s: 'triceps', t: 'ellipse', a: [128, 108, 9, 18] },
    { s: 'lower-back', t: 'rr', a: [89, 136, 22, 18, 7] },
    { s: 'glutes', t: 'rr', a: [80, 164, 40, 18, 12] },
    { s: 'hamstrings', t: 'ellipse', a: [85, 198, 12, 22] },
    { s: 'hamstrings', t: 'ellipse', a: [115, 198, 12, 22] },
    { s: 'calves', t: 'ellipse', a: [83, 238, 9, 17] },
    { s: 'calves', t: 'ellipse', a: [117, 238, 9, 17] }
  ]
};

function rr([x, y, w, h, r]) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M${x + k} ${y}h${w - 2 * k}a${k} ${k} 0 0 1 ${k} ${k}v${h - 2 * k}a${k} ${k} 0 0 1 ${-k} ${k}h${-(w - 2 * k)}a${k} ${k} 0 0 1 ${-k} ${-k}v${-(h - 2 * k)}a${k} ${k} 0 0 1 ${k} ${-k}z`;
}

// 线靠 stroke 表现粗细，其余靠 fill
function shape(part) {
  if (part.t === 'line') {
    const [x1, y1, x2, y2] = part.a;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-linecap="round"/>`;
  }
  if (part.t === 'path') return `<path d="${part.d || part.a}"/>`;
  const p = part.c || part.a;
  if (part.t === 'circle') return `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}"/>`;
  if (part.t === 'ellipse') return `<ellipse cx="${p[0]}" cy="${p[1]}" rx="${p[2]}" ry="${p[3]}"/>`;
  return `<path d="${rr(p)}"/>`;
}

const width = (part, grow) => (part.t === 'line' ? part.w + grow : grow);

function layer(part, color, grow) {
  const w = width(part, grow);
  return `<g fill="${color}" stroke="${color}" stroke-width="${w}">${shape(part)}</g>`;
}

export function bodyMapSVG({ view = 'front', colors = {}, size = 108, base = '#EAEEF1', stroke = '#CBD3DA', heat = null }) {
  const id = `bm-${view}-${Math.random().toString(36).slice(2, 7)}`;
  const list = MUSCLES[view] || [];

  // 每个部件单独描边，叠出纸片人的层次
  // 每个部件各自描边：先加粗描一圈边色，再用底色盖回来，只留最外 2.4px
  const body = BASE.map((p) => layer(p, stroke, 4.8) + layer(p, base, 0)).join('');

  const painted = list
    .map((m) => (colors[m.s] ? `<g fill="${colors[m.s]}">${shape(m)}</g>` : ''))
    .join('');

  const heatShapes = heat
    ? list
        .map((m) => {
          const v = heat[m.s];
          if (!v) return '';
          const col = v >= 4 ? '#2FA300' : v === 3 ? '#58CC02' : v === 2 ? '#8FDD4A' : '#C4ECA2';
          return `<g fill="${col}" opacity=".95">${shape(m)}</g>`;
        })
        .join('')
    : '';

  return `<svg class="bodymap" viewBox="0 0 200 282" width="${size}" height="${Math.round((size * 282) / 200)}" role="img" aria-label="肌群示意图">
<defs><clipPath id="${id}">${BASE.map((p) => shape(p)).join('')}</clipPath></defs>
${body}
<g clip-path="url(#${id})">${heat ? heatShapes : painted}</g>
</svg>`;
}
