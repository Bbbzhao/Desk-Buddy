// 动作库 —— M1 只放 3 个动作（推胸 / 划船 / 卷腹）。
// M2 补满 12 个时只需要往数组里继续加对象，前端、排课、打卡逻辑都不用改。
//
// 坐标：viewBox 0 0 240 240，侧视图，人物面朝右，坐在椅子上。
// rest / peak 两个关键帧只给关节点；tools/gen-svg.mjs 会把峰值位置
// 归一化到与静息帧同样的肢体长度（旋转不会变长），再生成动画。

export const SKELETON = {
  hip: [124, 160],
  shoulder: [132, 96],
  head: [144, 72],
  headR: 20,
  knee: [188, 166],
  ankle: [186, 212],
  toe: [208, 216],
  chair: {
    back: { x: 99, y: 84, w: 11, h: 84, r: 5 },
    seat: { x: 99, y: 166, w: 90, h: 10, r: 5 },
    legs: [[110, 176, 110, 212], [176, 176, 176, 212]],
  },
};

export const ACTIONS = [
  {
    id: 'seated-press',
    name: '坐姿推胸',
    group: 'chest',
    groupLabel: '胸',
    primary: ['胸大肌'],
    secondary: ['三角肌前束', '肱三头'],
    posture: 'seated',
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
      anchor: [100, 124],
      rest: { elbow: [155.4, 125.9], hand: [125.3, 136.8] },
      peak: { elbow: [168.5, 106.5], hand: [200.3, 109.8] },
      torso: { from: 0, to: 1.5 },
      muscles: [
        { cx: 136, cy: 114, rx: 14, ry: 10, rot: -16, color: 'primary' },
        { cx: 145, cy: 101, rx: 6, ry: 6, rot: 0, color: 'secondary' },
      ],
    },
  },
  {
    id: 'seated-row',
    name: '坐姿划船',
    group: 'back',
    groupLabel: '背',
    primary: ['背阔肌', '菱形肌'],
    secondary: ['肱二头', '三角后束'],
    posture: 'seated',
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
      anchor: [196, 210],
      rest: { elbow: [168, 116], hand: [200, 130] },
      peak: { elbow: [106, 130], hand: [140, 140] },
      torso: { from: 0, to: -3 },
      muscles: [
        { cx: 121, cy: 134, rx: 9.5, ry: 19, rot: 10, color: 'primary' },
        { cx: 145, cy: 100, rx: 6, ry: 6, rot: 0, color: 'secondary' },
      ],
    },
  },
  {
    id: 'seated-crunch',
    name: '坐姿卷腹',
    group: 'core',
    groupLabel: '核心',
    primary: ['腹直肌'],
    secondary: ['腹横肌', '腹斜肌'],
    posture: 'seated',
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
      torso: { from: -6, to: 26 },
      muscles: [
        { cx: 129, cy: 140, rx: 9, ry: 14, rot: 12, color: 'primary' },
        { cx: 137, cy: 138, rx: 4.5, ry: 11, rot: 12, color: 'secondary' },
      ],
    },
  },
];

export const ACTION_MAP = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
