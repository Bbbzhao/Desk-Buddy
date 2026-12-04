// 动作库 —— M1 只放 3 个动作（推胸 / 划船 / 卷腹）。
// M2 补满 12 个时只需要往数组里继续加对象，前端、排课、打卡逻辑都不用改。
//
// 坐标：viewBox 0 0 240 240，侧视图，人物面朝右，坐在椅子上。
// rest / peak 两个关键帧只给关节点；tools/gen-svg.mjs 会把峰值位置
// 归一化到与静息帧同样的肢体长度（旋转不会变长），再生成动画。

export const SKELETON = {
  hip: [124, 160],
  shoulder: [132, 96],
  head: [146, 64],
  headR: 19,
  knee: [188, 166],
  ankle: [186, 212],
  toe: [208, 216],
  chair: {
    back: { x: 92, y: 104, w: 14, h: 60, r: 7 },
    seat: { x: 93, y: 170, w: 104, h: 12, r: 6 },
    legs: [[102, 182, 102, 214], [186, 182, 186, 214]],
  },
};

export const ACTIONS = [
  {
    id: 'seated-press',
    heat: { p: { t: 0.38, dx: 15, dy: 0 }, s: { t: 0.08, dx: 3, dy: -3 } },
    name: '坐姿推胸',
    group: 'chest',
    groupLabel: '胸',
    primary: ['胸大肌'],
    secondary: ['三角肌前束', '肱三头'],
    posture: 'seated',
    body: { view: 'front', primary: ['chest'], secondary: ['front-delts', 'triceps'] },
    sets: 3,
    reps: 20,
    cues: [
      '带子绕过后背，两手各握一端，手肘略低于肩',
      '胸口先收紧，再把两只手往前推出去',
      '推到手臂将直未直就停，别把肘关节锁死',
    ],
    mistakes: ['耸肩、缩脖子借力', '推得太快，靠惯性甩出去'],
    breath: '推出时呼气，回位时吸气',
    anim: {
      anchor: [108, 148],
      bulge: 11,
      rest: { elbow: [152, 130], hand: [178, 112] },
      peak: { elbow: [176, 98], hand: [208, 90] },
      torso: { from: 0, to: 1.5 },
    },
  },
  {
    id: 'seated-row',
    heat: { p: { t: 0.34, dx: -11, dy: 0 }, s: { t: 0.08, dx: -2, dy: -2 } },
    name: '坐姿划船',
    group: 'back',
    groupLabel: '背',
    primary: ['背阔肌', '菱形肌'],
    secondary: ['肱二头', '三角后束'],
    posture: 'seated',
    body: { view: 'back', primary: ['lats'], secondary: ['traps', 'rear-delts', 'biceps'] },
    sets: 3,
    reps: 20,
    cues: [
      '一只脚踩住带子一端，另一端握在手里',
      '先收肩胛骨，再把肘往身体后面拉，肘贴着腰走',
      '回位慢一点，让背阔肌被拉长，别直接松手',
    ],
    mistakes: ['用腰往后仰来「拉」，背其实没发力', '肘往外张，变成练后束而不是练背'],
    breath: '拉回时呼气，伸出去时吸气',
    anim: {
      anchor: [189, 207],
      bulge: 8,
      rest: { elbow: [168, 116], hand: [200, 130] },
      peak: { elbow: [106, 130], hand: [140, 140] },
      torso: { from: 0, to: -3 },
    },
  },
  {
    id: 'seated-crunch',
    heat: { p: { t: 0.7, dx: 6, dy: 0 }, s: { t: 0.7, dx: -9, dy: 0 } },
    name: '坐姿卷腹',
    group: 'core',
    groupLabel: '核心',
    primary: ['腹直肌'],
    secondary: ['腹横肌', '腹斜肌'],
    posture: 'seated',
    body: { view: 'front', primary: ['abs'], secondary: ['obliques'] },
    sets: 3,
    reps: 20,
    cues: [
      '带子绕过后背，手肘夹在身体两侧，两手在胸前交握',
      '呼气的时候把胸口往肚脐方向卷，像把自己折叠起来',
      '腰别往前塌，靠腹肌把上身「收」回来',
    ],
    mistakes: ['用脖子和手把脑袋往前拽', '靠腰往后倒来制造幅度'],
    breath: '卷起时呼气，还原时吸气',
    anim: {
      anchor: [100, 150],
      rest: { elbow: [150, 128], hand: [124, 136] },
      peak: { elbow: [150, 128], hand: [124, 136] },
      torso: { from: -4, to: 19 },
    },
  },
];

export const ACTION_MAP = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
