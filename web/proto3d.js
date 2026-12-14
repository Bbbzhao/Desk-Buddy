// 3D 样张：带骨骼的现成角色 + 关节方向驱动（原型，不属于正式页面）
// 逐帧用「世界方向」去瞄准骨骼，所以换任何一套 humanoid 骨骼都能复用同一套动作参数。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ---------------- 模型清单 ---------------- */
const MODELS = {
  casual: { file: '/models/men-casual.glb', label: '休闲男 (Casual)', height: 1.62 },
  casual2: { file: '/models/men-casual2.glb', label: '休闲男 2', height: 1.62 },
  wcasual: { file: '/models/women-casual.glb', label: '休闲女', height: 1.56 },
  suit: { file: '/models/men-suit.glb', label: '西装男', height: 1.64 },
  quaternius: { file: '/models/modular_men-Worker.glb', label: '工人', height: 1.62 },
  adventurer: { file: '/models/men-adventurer.glb', label: '冒险者', height: 1.62 },
  beach: { file: '/models/men-beach.glb', label: '沙滩男', height: 1.62 },
  farmer: { file: '/models/men-farmer.glb', label: '农夫', height: 1.62 },
  xbot: { file: '/models/Xbot.glb', label: 'Mixamo Xbot', height: 1.72, tint: '#D8D0C4' },
  soldier: { file: '/models/Soldier.glb', label: 'Mixamo Soldier', height: 1.78, tint: '#D8D0C4' },
  pltchar: { file: '/models/platformer-character.glb', label: '平台跳跃主角', height: 1.5 },
  plthuman: { file: '/models/platformer-humanoid.glb', label: '平台跳跃人形', height: 1.5 },
};


/* ---------------- 场景 ---------------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#F7F9F6');

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60);
camera.position.set(0.9, 1.5, 3.35);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.enablePan = false;
controls.minDistance = 1.4;
controls.maxDistance = 5;
controls.minPolarAngle = 0.6;
controls.maxPolarAngle = 1.6;
controls.target.set(0, 0.66, 0);

scene.add(new THREE.HemisphereLight('#FFFFFF', '#C9D3C6', 1.15));
const key = new THREE.DirectionalLight('#FFF6EC', 2.3);
key.position.set(1.7, 5.4, 2.1);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 0.4;
key.shadow.camera.far = 12;
key.shadow.camera.left = -1.8;
key.shadow.camera.right = 1.8;
key.shadow.camera.top = 2.6;
key.shadow.camera.bottom = -0.6;
key.shadow.bias = -0.001;
key.shadow.radius = 3.5;
scene.add(key);
const fill = new THREE.DirectionalLight('#E8F4DC', 0.55);
fill.position.set(-2.6, 1.6, 1.4);
scene.add(fill);
const rim = new THREE.DirectionalLight('#DCEAFF', 1.35);
rim.position.set(-1.4, 2.2, -2.6);
scene.add(rim);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(9, 64),
  new THREE.MeshStandardMaterial({ color: '#EFF3EB', roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* --------- 出图模式：?shot=1 透明背景、无 UI，用于离线烘焙 3D 帧 --------- */
const SHOT = new URLSearchParams(location.search).has('shot');
if (SHOT) {
  document.body.classList.add('shot');
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  renderer.setClearColor(0x000000, 0);
  scene.background = null;
  ground.material = new THREE.ShadowMaterial({ color: '#243020', opacity: 0.16 });
  window.__t = 0.5;
}

/* ---------------- 椅子（按身高重建） ---------------- */
const chairMat = new THREE.MeshStandardMaterial({ color: '#E9EEF2', roughness: 0.62, metalness: 0.03 });
const chair = new THREE.Group();
scene.add(chair);
let chairParts = [];
function clearChair() {
  for (const m of chairParts) { chair.remove(m); m.geometry.dispose(); }
  chairParts = [];
}
function part(w, h, d, x, y, z, color) {
  const mat = color ? new THREE.MeshStandardMaterial({ color, roughness: 0.62 }) : chairMat;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  chair.add(m);
  chairParts.push(m);
  return m;
}
function buildChair(seatY, scale = 1, cx = 0, cz = 0) {
  clearChair();
  const w = 0.46 * scale;
  const d = 0.42 * scale;
  part(w, 0.055 * scale, d, cx, seatY, cz);
  part(w - 0.03 * scale, 0.03 * scale, d - 0.03 * scale, cx, seatY + 0.042 * scale, cz);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    part(0.04 * scale, seatY, 0.04 * scale, cx + x * (w / 2 - 0.035), seatY / 2, cz + z * (d / 2 - 0.045));
  }
  // 一圈横撑，让凳子不像四根棍子
  part(w - 0.06 * scale, 0.028 * scale, 0.028 * scale, cx, seatY * 0.42, cz + d / 2 - 0.045);
  part(w - 0.06 * scale, 0.028 * scale, 0.028 * scale, cx, seatY * 0.42, cz - d / 2 + 0.045);
}

/* ---------------- 角色 ---------------- */
const rig = {
  model: null, bones: {}, bodyMats: [], meshes: [], bind: new Map(),
  lengths: { thigh: 0.42, shin: 0.42, arm: 0.3, fore: 0.26, shoulder: 0.07 },
};

const NORM = (n) => n.replace(/[^a-z0-9]/gi, '').toLowerCase();
const ALIASES = {
  hips: ['Hips', 'mixamorig:Hips', 'Root'],
  spine: ['Abdomen', 'Spine', 'mixamorig:Spine'],
  chest: ['Chest', 'Spine1', 'mixamorig:Spine1', 'Spine2', 'mixamorig:Spine2'],
  neck: ['Neck', 'mixamorig:Neck'],
  head: ['Head', 'mixamorig:Head'],
  shoulderL: ['Shoulder.L', 'LeftShoulder', 'mixamorig:LeftShoulder'],
  shoulderR: ['Shoulder.R', 'RightShoulder', 'mixamorig:RightShoulder'],
  armL: ['UpperArm.L', 'LeftArm', 'mixamorig:LeftArm'],
  armR: ['UpperArm.R', 'RightArm', 'mixamorig:RightArm'],
  foreL: ['LowerArm.L', 'LeftForeArm', 'mixamorig:LeftForeArm'],
  foreR: ['LowerArm.R', 'RightForeArm', 'mixamorig:RightForeArm'],
  handL: ['Hand.L', 'LeftHand', 'mixamorig:LeftHand'],
  handR: ['Hand.R', 'RightHand', 'mixamorig:RightHand'],
  thighL: ['UpperLeg.L', 'LeftUpLeg', 'mixamorig:LeftUpLeg'],
  thighR: ['UpperLeg.R', 'RightUpLeg', 'mixamorig:RightUpLeg'],
  shinL: ['LowerLeg.L', 'LeftLeg', 'mixamorig:LeftLeg'],
  shinR: ['LowerLeg.R', 'RightLeg', 'mixamorig:RightLeg'],
  footL: ['Foot.L', 'LeftFoot', 'mixamorig:LeftFoot'],
  footR: ['Foot.R', 'RightFoot', 'mixamorig:RightFoot'],
};

function resolveBones() {
  const all = new Map();
  rig.model.traverse((o) => {
    if (o.isBone) all.set(NORM(o.name), o);
  });
  const out = {};
  for (const [key, list] of Object.entries(ALIASES)) {
    for (const cand of list) {
      const hit = all.get(NORM(cand)) || all.get(NORM(cand.replace('mixamorig:', '')));
      if (hit) { out[key] = hit; break; }
    }
  }
  return out;
}

/* ---------------- 肌群锚点 ---------------- */
function muscleAnchors(B) {
  const get = (n) => (B[n] ? B[n].getWorldPosition(new THREE.Vector3()) : null);
  const mid = (n1, n2, off = new THREE.Vector3()) => {
    const a = get(n1);
    const c = get(n2);
    if (!a || !c) return null;
    return a.add(c).multiplyScalar(0.5).add(off);
  };
  const at = (n, off) => {
    const a = get(n);
    return a ? a.add(off) : null;
  };
  const lerp = (n1, n2, k, off) => {
    const a = get(n1);
    const c = get(n2);
    if (!a || !c) return null;
    return a.lerp(c, k).add(off);
  };
  const out = [];
  const add = (group, point, radius) => {
    if (!point) return;
    const r = Array.isArray(radius) ? radius : [radius, radius, radius];
    out.push({ group, point, radius: r });
  };
  add('traps', mid('neck', 'chest1', new THREE.Vector3(0, 0.03, -0.05)), [0.08, 0.05, 0.085]);
  add('lower-back', mid('spine', 'hips', new THREE.Vector3(0, 0.015, -0.075)), [0.085, 0.07, 0.085]);
  for (const s2 of ['L', 'R']) {
    const sx = s2 === 'L' ? 1 : -1;
    // 胸分左右两块，中间留一道胸骨缝，才不像一块红围兜
    add('chest', mid('chest', 'arm' + s2, new THREE.Vector3(0, -0.008, 0.03)), [0.105, 0.085, 0.3]);
    add('front-delts', mid('arm' + s2, 'shoulder' + s2, new THREE.Vector3(0, 0, 0.035)), [0.06, 0.06, 0.16]);
    add('rear-delts', mid('arm' + s2, 'shoulder' + s2, new THREE.Vector3(0, 0, -0.035)), [0.06, 0.06, 0.055]);
    add('biceps', mid('arm' + s2, 'fore' + s2, new THREE.Vector3(0, 0, 0.028)), 0.055);
    add('triceps', mid('arm' + s2, 'fore' + s2, new THREE.Vector3(0, 0, -0.03)), 0.055);
    add('forearms', mid('fore' + s2, 'hand' + s2), 0.055);
    add('lats', lerp('chest', 'hips', 0.34, new THREE.Vector3(sx * 0.105, 0, -0.05)), [0.05, 0.155, 0.07]);
    add('obliques', lerp('hips', 'chest', 0.5, new THREE.Vector3(sx * 0.075, 0, 0.02)), [0.05, 0.075, 0.3]);
    add('glutes', mid('thigh' + s2, 'hips', new THREE.Vector3(0, -0.03, -0.06)), 0.08);
    add('quads', mid('thigh' + s2, 'shin' + s2, new THREE.Vector3(0, 0, 0.02)), 0.1);
    add('hamstrings', mid('thigh' + s2, 'shin' + s2, new THREE.Vector3(0, 0, -0.035)), 0.085);
    add('calves', mid('shin' + s2, 'foot' + s2, new THREE.Vector3(0, 0, -0.02)), 0.075);
    add('shins', mid('shin' + s2, 'foot' + s2, new THREE.Vector3(0, 0, 0.02)), 0.06);
    for (let row = 0; row < 3; row++) {
      add('abs', lerp('hips', 'chest', 0.4 + row * 0.19, new THREE.Vector3(sx * 0.032, 0, 0.035)), [0.045, 0.042, 0.3]);
    }
  }
  return out;
}

function classifyMuscles() {
  // 只在载入时算一次：把每个顶点经蒙皮 + 世界矩阵变到世界空间，
  // 再按“离哪块肌肉的锚点最近”打标签。Xbot 这类模型的几何是厘米级、
  // 骨骼世界坐标是米级，所以必须走 applyBoneTransform 而不是几何局部坐标。
  const anchors = muscleAnchors(rig.bones);
  rig.model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  rig.muscle = [];
  for (const mesh of rig.meshes) {
    const pos = mesh.geometry.attributes.position;
    const nAttr = mesh.geometry.attributes.normal;
    const n = pos.count;
    const id = new Uint8Array(n);
    const w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      if (mesh.isSkinnedMesh && mesh.applyBoneTransform) mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      const nrm = nAttr ? new THREE.Vector3().fromBufferAttribute(nAttr, i).transformDirection(mesh.matrixWorld) : null;
      let best = 0;
      let bestI = -1;
      for (let k = 0; k < anchors.length; k++) {
        const it = anchors[k];
        const r = it.radius;
        const dx = (v.x - it.point.x) / r[0];
        const dy = (v.y - it.point.y) / r[1];
        const dz = (v.z - it.point.z) / r[2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > 1) continue;
        if (nrm) {
          if (FRONT_ONLY.has(it.group) && nrm.z < (FRONT_Z[it.group] ?? 0.18)) continue;
          if (BACK_ONLY.has(it.group) && nrm.z > -(BACK_Z[it.group] ?? 0.18)) continue;
        }
        const side = MUSCLE_SIDE[it.group] ?? 0;
        if (side && (v.z - it.point.z) * side < -r[2] * 0.35) continue;
        let m = 1 - THREE.MathUtils.smoothstep(0.72, 1.0, d);
      if (it.group === 'chest') m *= THREE.MathUtils.smoothstep(Math.abs(v.x), 0.01, 0.035);
      if (it.group === 'lats') m *= THREE.MathUtils.smoothstep(Math.abs(v.x), 0.03, 0.062);
        if (m > best) { best = m; bestI = k; }
      }
      if (bestI >= 0) { id[i] = bestI + 1; w[i] = best; }
    }
    rig.muscle.push({ mesh, id, w, groups: anchors.map((it) => it.group) });
  }
}

// 给素模“穿衣服”：按顶点离哪根骨最近打分区标签（0 皮肤 / 1 上衣 / 2 短裤 / 3 头发 / 4 鞋）
const BODY_REGION_BONES = [
  ['head', 3], ['neck', 0], ['chest', 1], ['spine', 1], ['hips', 2],
  ['thighL', 2], ['thighR', 2], ['shinL', 0], ['shinR', 0], ['footL', 0], ['footR', 0],
  ['shoulderL', 1], ['shoulderR', 1], ['armL', 0], ['armR', 0], ['foreL', 0], ['foreR', 0],
  ['handL', 0], ['handR', 0],
];
const isHairNormal = (n) => n && (n.y > 0.28 || n.z < -0.25);

function paintBody() {
  rig.model.updateMatrixWorld(true);
  const pts = BODY_REGION_BONES
    .map(([k, r]) => [rig.bones[k], r])
    .filter(([b]) => b)
    .map(([b, r]) => [b.getWorldPosition(new THREE.Vector3()), r]);
  const v = new THREE.Vector3();
  for (const mesh of rig.meshes) {
    const pos = mesh.geometry.attributes.position;
    const nAttr = mesh.geometry.attributes.normal;
    const reg = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (mesh.isSkinnedMesh && mesh.applyBoneTransform) mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      let best = 1e9;
      let bestReg = 0;
      for (const [b, r] of pts) {
        const d = v.distanceToSquared(b);
        if (d < best) { best = d; bestReg = r; }
      }
      // 头顶和脑后算头发
      if (bestReg === 3) {
        const nrm = nAttr ? new THREE.Vector3().fromBufferAttribute(nAttr, i).transformDirection(mesh.matrixWorld) : null;
        if (!isHairNormal(nrm)) bestReg = 0;
      }
      reg[i] = bestReg;
    }
    mesh.geometry.setAttribute('aReg', new THREE.BufferAttribute(reg, 1));
  }
}

const BODY_COLORS = {
  uSkin: { value: new THREE.Color('#FFD3AE') },
  uShirt: { value: new THREE.Color('#58CC02') },
  uShorts: { value: new THREE.Color('#3D4A3C') },
  uHair: { value: new THREE.Color('#3A3A3A') },
  uShoe: { value: new THREE.Color('#333B33') },
};

const MUSCLE_VERT = 'attribute float aPri;\nattribute float aSec;\nattribute float aReg;\nvarying float vPri;\nvarying float vSec;\nvarying float vReg;\n';
const MUSCLE_FRAG = 'uniform vec3 uPriColor;\nuniform vec3 uSecColor;\nuniform float uPriAmt;\nuniform float uSecAmt;\nvarying float vPri;\nvarying float vSec;\nvarying float vReg;\nuniform vec3 uSkin;\nuniform vec3 uShirt;\nuniform vec3 uShorts;\nuniform vec3 uHair;\nuniform vec3 uShoe;\n';
const glow = {
  uPriColor: { value: new THREE.Color('#FF4B4B') },
  uSecColor: { value: new THREE.Color('#FFC800') },
  uPriAmt: { value: 0.95 },
  uSecAmt: { value: 0.55 },
};

const FRONT_ONLY = new Set(['chest', 'abs', 'obliques', 'quads', 'shins']);
// 每块肌肉单独一格「法线朝前的程度」：胸最严，不然从背后也能看见胸口一片红
const FRONT_Z = { chest: 0.40, abs: 0.32, obliques: 0.20, quads: 0.15, shins: 0.15 };
const BACK_Z = { lats: 0.26, traps: 0.28, 'lower-back': 0.26, hamstrings: 0.18, calves: 0.15, glutes: 0.15 };
const BACK_ONLY = new Set(['lats', 'traps', 'lower-back', 'hamstrings', 'calves', 'glutes']);
const MUSCLE_SIDE = {
  chest: 1, abs: 1, obliques: 1, 'front-delts': 1, biceps: 1, quads: 1, shins: 1, forearms: 0,
  traps: -1, lats: -1, 'rear-delts': -1, triceps: -1, 'lower-back': -1, glutes: -1, hamstrings: -1, calves: -1,
};

function paintMuscles(name) {
  const ex = EX[name];
  if (!ex) return;
  const pri = ex.primary || [];
  const sec = ex.secondary || [];
  for (const rec of rig.muscle || []) {
    const { mesh, id, w, groups } = rec;
    const geo = mesh.geometry;
    const aPri = new Float32Array(id.length);
    const aSec = new Float32Array(id.length);
    for (let i = 0; i < id.length; i++) {
      const g = id[i] ? groups[id[i] - 1] : '';
      if (!g) continue;
      if (pri.includes(g)) aPri[i] = w[i];
      else if (sec.includes(g)) aSec[i] = w[i];
    }
    geo.setAttribute('aPri', new THREE.BufferAttribute(aPri, 1));
    geo.setAttribute('aSec', new THREE.BufferAttribute(aSec, 1));
  }
}

/* ---------------- 动作参数（世界方向，角色朝 +Z） ---------------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const SEATED = {
  neck: [V(0, 1, 0.03), V(0, 1, 0.03)],
  spine: [V(0, 1, 0.05), V(0, 1, 0.05)],
  chest: [V(0, 1, 0.04), V(0, 1, 0.04)],
  upperL: [V(0.26, -1, 0.12), V(0.26, -1, 0.12)],
  foreL: [V(0.16, -0.5, 0.86), V(0.16, -0.5, 0.86)],
  thighL: [V(0.06, -0.04, 1), V(0.06, -0.04, 1)],
  shinL: [V(0, -1, 0.02), V(0, -1, 0.02)],
  footL: [V(0, 0, 1), V(0, 0, 1)],
};

const STAND = {
  ...SEATED,
  spine: [V(0, 1, 0.02), V(0, 1, 0.02)],
  chest: [V(0, 1, 0.01), V(0, 1, 0.01)],
  thighL: [V(0.05, -0.99, 0.02), V(0.05, -0.99, 0.02)],
  shinL: [V(0, -0.99, -0.02), V(0, -0.99, -0.02)],
  footL: [V(0, -0.04, 1), V(0, -0.04, 1)],
};

const EX = {
  'seated-press': {
    name: '坐姿推胸', meta: '胸大肌 · 三角肌前束 · 肱三头肌',
    primary: ['chest'], secondary: ['front-delts', 'triceps'],
    band: { type: 'back', y: 0.62 },
    from: {
      ...SEATED,
      upperL: [V(0.34, -0.86, -0.38), V(0.34, -0.86, -0.38)],
      foreL: [V(-0.18, 0.42, 0.89), V(-0.18, 0.42, 0.89)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.62, -0.30, 0.72), V(0.42, -0.20, 0.88)],
      foreL: [V(-0.30, 0.10, 0.95), V(-0.16, 0.08, 0.98)],
    },
  },
  'seated-row': {
    name: '坐姿划船', meta: '背阔肌 · 斜方肌 · 肱二头肌',
    primary: ['lats'], secondary: ['traps', 'rear-delts', 'biceps'],
    band: { type: 'back', y: 0.45 },
    from: { ...SEATED },
    to: {
      ...SEATED,
      spine: [V(0, 1, -0.03), V(0, 1, -0.03)],
      upperL: [V(0.34, -0.62, -0.70), V(0.34, -0.62, -0.70)],
      foreL: [V(0.02, 0.30, -0.95), V(0.02, 0.30, -0.95)],
    },
  },
  'seated-crunch': {
    name: '坐姿卷腹', meta: '腹直肌 · 腹斜肌',
    primary: ['abs'], secondary: ['obliques'],
    band: { type: 'back', y: 0.45 },
    from: {
      ...SEATED,
      spine: [V(0, 1, 0.1), V(0, 1, 0.1)],
      upperL: [V(0.72, 0.18, 0.28), V(0.72, 0.18, 0.28)],
      foreL: [V(-0.62, 0.5, 0.6), V(-0.62, 0.5, 0.6)],
    },
    to: {
      ...SEATED,
      spine: [V(0, 0.86, 0.5), V(0, 0.86, 0.5)],
      chest: [V(0, 0.9, 0.44), V(0, 0.9, 0.44)],
      upperL: [V(0.66, 0.1, 0.24), V(0.66, 0.1, 0.24)],
      foreL: [V(-0.5, 0.72, 0.02), V(-0.5, 0.72, 0.02)],
    },
  },

  'seated-fly': {
    name: '坐姿夹胸', meta: '胸大肌内侧 · 三角肌前束',
    primary: ['chest'], secondary: ['front-delts'],
    band: { type: 'back' },
    from: {
      ...SEATED,
      upperL: [V(0.93, -0.12, -0.34), V(0.93, -0.12, -0.34)],
      foreL: [V(0.62, 0.05, 0.78), V(0.62, 0.05, 0.78)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.55, -0.12, 0.83), V(0.55, -0.12, 0.83)],
      foreL: [V(-0.45, 0.02, 0.89), V(-0.45, 0.02, 0.89)],
    },
  },
  'straight-pulldown': {
    name: '直臂下压', meta: '背阔肌 · 大圆肌 · 肱三头长头',
    primary: ['lats'], secondary: ['triceps'],
    band: { type: 'back', y: 0.85 },
    from: {
      ...SEATED,
      upperL: [V(0.35, 0.55, 0.76), V(0.35, 0.55, 0.76)],
      foreL: [V(0.12, 0.75, 0.65), V(0.12, 0.75, 0.65)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.30, -0.86, 0.42), V(0.30, -0.86, 0.42)],
      foreL: [V(0.06, -0.95, 0.31), V(0.06, -0.95, 0.31)],
    },
  },
  'shoulder-press': {
    name: '坐姿肩推', meta: '三角肌 · 肱三头肌',
    primary: ['front-delts'], secondary: ['triceps', 'traps'],
    band: { type: 'back', y: 0.62 },
    from: {
      ...SEATED,
      upperL: [V(0.55, -0.30, -0.10), V(0.55, -0.30, -0.10)],
      foreL: [V(-0.20, 0.94, 0.12), V(-0.20, 0.94, 0.12)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.35, 0.90, 0.12), V(0.35, 0.90, 0.12)],
      foreL: [V(0.10, 0.97, 0.05), V(0.10, 0.97, 0.05)],
    },
  },
  'lateral-raise': {
    name: '坐姿侧平举', meta: '三角肌中束',
    primary: ['front-delts'], secondary: ['traps'],
    band: { type: 'back', y: 0.62 },
    from: {
      ...SEATED,
      upperL: [V(0.22, -0.95, 0.05), V(0.22, -0.95, 0.05)],
      foreL: [V(0.12, -0.97, 0.10), V(0.12, -0.97, 0.10)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.94, 0.20, 0.02), V(0.94, 0.20, 0.02)],
      foreL: [V(0.84, 0.44, 0.05), V(0.84, 0.44, 0.05)],
    },
  },
  'external-rotation': {
    name: '坐姿肩外旋', meta: '冈下肌 · 小圆肌',
    primary: ['rear-delts'], secondary: ['traps'],
    band: { type: 'back', y: 0.45 },
    from: {
      ...SEATED,
      upperL: [V(0.26, -0.95, 0.08), V(0.26, -0.95, 0.08)],
      foreL: [V(0.82, -0.08, 0.56), V(0.82, -0.08, 0.56)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.26, -0.95, 0.08), V(0.26, -0.95, 0.08)],
      foreL: [V(0.58, 0.06, -0.81), V(0.58, 0.06, -0.81)],
    },
  },
  'seated-curl': {
    name: '坐姿二头弯举', meta: '肱二头肌 · 肱肌',
    primary: ['biceps'], secondary: ['forearms'],
    band: { type: 'back', y: 0.30 },
    from: {
      ...SEATED,
      upperL: [V(0.30, -0.93, 0.20), V(0.30, -0.93, 0.20)],
      foreL: [V(0.10, -0.96, 0.25), V(0.10, -0.96, 0.25)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.30, -0.93, 0.20), V(0.30, -0.93, 0.20)],
      foreL: [V(-0.25, 0.80, 0.55), V(-0.25, 0.80, 0.55)],
    },
  },
  'seated-triceps': {
    name: '坐姿三头下压', meta: '肱三头肌',
    primary: ['triceps'], secondary: ['forearms'],
    band: { type: 'back' },
    from: {
      ...SEATED,
      upperL: [V(0.35, -0.55, -0.76), V(0.35, -0.55, -0.76)],
      foreL: [V(0.10, 0.72, -0.68), V(0.10, 0.72, -0.68)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.35, -0.55, -0.76), V(0.35, -0.55, -0.76)],
      foreL: [V(0.05, -0.88, -0.47), V(0.05, -0.88, -0.47)],
    },
  },
  'seated-antirotation': {
    name: '坐姿抗旋', meta: '腹斜肌 · 腹横肌',
    primary: ['obliques'], secondary: ['abs'],
    band: { type: 'anchor', at: [0.62, 0.92, 0.10] },
    from: {
      ...SEATED,
      upperL: [V(0.30, -0.16, 0.94), V(0.30, -0.16, 0.94)],
      foreL: [V(0.08, 0.02, 0.99), V(0.08, 0.02, 0.99)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.42, -0.16, 0.89), V(0.42, -0.16, 0.89)],
      foreL: [V(-0.20, 0.02, 0.98), V(-0.20, 0.02, 0.98)],
    },
  },
  'chest-opener': {
    name: '开肩伸展', meta: '胸大肌 · 胸小肌 · 三角肌前束',
    primary: ['chest'], secondary: ['front-delts'],
    band: { type: 'back', y: 0.62 },
    from: {
      ...SEATED,
      upperL: [V(0.35, -0.85, -0.38), V(0.35, -0.85, -0.38)],
      foreL: [V(0.25, -0.55, -0.80), V(0.25, -0.55, -0.80)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.45, -0.35, -0.82), V(0.45, -0.35, -0.82)],
      foreL: [V(0.15, 0.30, -0.94), V(0.15, 0.30, -0.94)],
    },
  },
  'w-pulldown': {
    name: 'W 下拉', meta: '背阔肌 · 菱形肌 · 三角肌后束',
    primary: ['lats'], secondary: ['rear-delts', 'biceps'],
    band: { type: 'back', y: 0.90 },
    from: {
      ...SEATED,
      upperL: [V(0.30, 0.88, -0.10), V(0.30, 0.88, -0.10)],
      foreL: [V(-0.10, 0.96, 0.08), V(-0.10, 0.96, 0.08)],
    },
    to: {
      ...SEATED,
      upperL: [V(0.60, -0.40, -0.30), V(0.60, -0.40, -0.30)],
      foreL: [V(-0.30, 0.70, 0.40), V(-0.30, 0.70, 0.40)],
    },
  },
};

/* ---------------- 摆姿势 ---------------- */
function aim(bone, child, dir) {
  if (!bone || !child) return;
  const local = child.position;
  if (local.lengthSq() < 1e-12) return;
  const l = local.clone().normalize();
  if (l.distanceTo(dir.clone().normalize()) < 1e-4) return;
  const qp = bone.parent ? bone.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
  const target = dir.clone().normalize().applyQuaternion(qp.clone().invert());
  bone.quaternion.setFromUnitVectors(l, target);
  bone.updateMatrixWorld(true);
}

function ensureFlip() {
  if (rig._flip) return rig._flip;
  const m = {};
  const v = new THREE.Vector3();
  for (const [k, b] of Object.entries(rig.bones)) m[k] = b.getWorldPosition(v).x < 0;
  rig._flip = m;
  return m;
}

function poseAt(ex, t) {
  if (window.__nopose) return;
  const e = t < 0.5 ? t * 2 : (1 - t) * 2;
  const ease = e * e * (3 - 2 * e);
  const P = ex.from;
  const Q = ex.to;
  const pick = (key, mirror) => {
    const alt = key.endsWith('L') ? key.slice(0, -1) + 'R' : key.slice(0, -1) + 'L';
    const k2 = (P[key] || Q[key]) ? key : alt;
    const pair = P[k2] || Q[k2];
    if (!pair) throw new Error('no pose for ' + key);
    const v = pair[0].clone().lerp((Q[k2] || pair)[1], ease);
    if (mirror) v.x *= -1;
    return v.normalize();
  };
  const B = rig.bones;
  const F = ensureFlip();
  const flip = (k) => F[k];
  aim(B.spine, B.chest, pick('spine'));
  aim(B.chest, B.neck, pick('chest'));
  if (B.neck && B.head) aim(B.neck, B.head, pick('neck'));
  aim(B.armL, B.foreL, pick('upperL', flip('armL')));
  aim(B.foreL, B.handL, pick('foreL', flip('foreL')));
  aim(B.armR, B.foreR, pick('upperL', flip('armR')));
  aim(B.foreR, B.handR, pick('foreL', flip('foreR')));
  aim(B.thighL, B.shinL, pick('thighL', flip('thighL')));
  aim(B.shinL, B.footL, pick('shinL', flip('shinL')));
  aim(B.thighR, B.shinR, pick('thighR', flip('thighR')));
  aim(B.shinR, B.footR, pick('shinR', flip('shinR')));
  aim(B.footL, B.toeL || B.footL.children[0] || B.footL, pick('footL', flip('footL')));
  aim(B.footR, B.toeR || B.footR.children[0] || B.footR, pick('footR', flip('footR')));
  rig.model.updateMatrixWorld(true);
  if (window.__dbgon) {
    const sp = B.spine.getWorldPosition(new THREE.Vector3());
    const ch = B.chest.getWorldPosition(new THREE.Vector3());
    const sd = ch.clone().sub(sp).normalize();
    let d = document.getElementById('dbgout');
    if (!d) {
      d = document.createElement('div');
      d.id = 'dbgout';
      d.style.cssText = 'position:fixed;left:10px;top:96px;z-index:99;font:16px monospace;background:#111;color:#0f0;padding:8px;white-space:pre';
      document.body.appendChild(d);
    }
    d.textContent = 'spineDir z=' + sd.z.toFixed(2) + ' lean=' + (Math.atan2(sd.z, sd.y) * 180 / Math.PI).toFixed(0) + 'deg' +
      '\nspineY=' + sp.y.toFixed(2) + ' chestY=' + ch.y.toFixed(2);
  }
}

/* ---------------- 弹力带（扁平带身 + 自然下垂） ---------------- */
const bandMat = new THREE.MeshStandardMaterial({ color: '#86C63C', roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide });
const bandGroup = new THREE.Group();
scene.add(bandGroup);
let bandMeshes = [];
function clearBand() {
  for (const m of bandMeshes) { bandGroup.remove(m); m.geometry.dispose(); }
  bandMeshes = [];
}

// 沿折线生成有厚度的扁平带：宽 W、厚 T，自带 4 个面
function ribbon(pts, opt = {}) {
  const W = opt.width ?? 0.03, T = opt.thick ?? 0.007;
  const clean = [pts[0]];
  for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(clean[clean.length - 1]) > 1e-4) clean.push(pts[i]);
  if (clean.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(clean, false, 'catmullrom', 0.35);
  const N = Math.min(64, Math.max(12, Math.round(curve.getLength() / 0.018)));
  const up = new THREE.Vector3(0, 1, 0);
  const pos = [], idx = [], rows = [];
  const push = (v) => { pos.push(v.x, v.y, v.z); return pos.length / 3 - 1; };
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const pnt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    let side = new THREE.Vector3().crossVectors(tan, up);
    if (side.lengthSq() < 1e-7) side.set(1, 0, 0);
    side.normalize();
    const nrm = new THREE.Vector3().crossVectors(side, tan).normalize();
    const hw = W / 2, ht = T / 2;
    rows.push([
      push(pnt.clone().addScaledVector(side, hw).addScaledVector(nrm, ht)),
      push(pnt.clone().addScaledVector(side, -hw).addScaledVector(nrm, ht)),
      push(pnt.clone().addScaledVector(side, -hw).addScaledVector(nrm, -ht)),
      push(pnt.clone().addScaledVector(side, hw).addScaledVector(nrm, -ht)),
    ]);
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    const quad = (x0, y0, x1, y1) => idx.push(x0, y0, y1, x0, y1, x1);
    quad(a[0], a[1], b[0], b[1]);
    quad(a[3], a[2], b[3], b[2]);
    quad(a[0], a[3], b[0], b[3]);
    quad(a[1], a[2], b[1], b[2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, opt.mat || bandMat);
  m.castShadow = true;
  bandGroup.add(m);
  bandMeshes.push(m);
}

const sag = (a, b, k) => a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -k, 0));

function updateBand(ex) {
  if (!rig.bones.handL) return;
  clearBand();
  const B = rig.bones;
  const l = B.handL.getWorldPosition(new THREE.Vector3());
  const r = B.handR.getWorldPosition(new THREE.Vector3());
  const cfg = ex.band;
  if (!cfg) return;

  if (cfg.type === 'feet') {
    const fL = B.footL.getWorldPosition(new THREE.Vector3());
    const fR = B.footR.getWorldPosition(new THREE.Vector3());
    const mid = fL.clone().lerp(fR, 0.5).add(new THREE.Vector3(0, 0.03, 0.13));
    ribbon([fL.clone().add(new THREE.Vector3(0, 0.03, 0.09)), mid, fR.clone().add(new THREE.Vector3(0, 0.03, 0.09))]);
    ribbon([l, sag(l, mid, 0.018), mid]);
    ribbon([r, sag(r, mid, 0.018), mid]);
  } else if (cfg.type === 'feet-side') {
    // 手举得比胸口高（肩推、侧平举、直臂下压）：两条带子各自沿身体外侧落到同侧脚边，
    // 不走中间那个点，否则会横穿躯干
    const gL = B.footL.getWorldPosition(new THREE.Vector3());
    const gR = B.footR.getWorldPosition(new THREE.Vector3());
    for (const [h, f] of [[l, gL], [r, gR]]) {
      const foot = f.clone().add(new THREE.Vector3(Math.sign(f.x - h.x) * 0.02, 0.03, 0.06));
      const knee = foot.clone();
      knee.y *= 0.55;
      knee.x = h.x * 0.85 + foot.x * 0.15;
      knee.z = Math.max(h.z * 0.5, 0.16);
      ribbon([h, knee, foot]);
    }
  } else if (cfg.type === 'anchor') {
    const a = new THREE.Vector3(...cfg.at);
    ribbon([l, sag(l, a, 0.02), a]);
    ribbon([r, sag(r, a, 0.02), a]);
  } else {
    // 一条带子从左手绕到背后再到右手（贴着躯干，别戳出去）
    const chest = B.chest.getWorldPosition(new THREE.Vector3());
    const shL = B.shoulderL.getWorldPosition(new THREE.Vector3());
    const shR = B.shoulderR.getWorldPosition(new THREE.Vector3());
    const halfW = Math.max(Math.abs(shL.x), Math.abs(shR.x)) + 0.028;
    const y = (shL.y + shR.y) * 0.5 - 0.075;
    const zBack = chest.z - (cfg.depth ?? 0.128);
    const sL = Math.sign(l.x) || 1;
    const sR = Math.sign(r.x) || -1;
    // 两条带子从手伸到背后同一点：中间那段被躯干挡住，就自然成了「绕背」
    const mid = new THREE.Vector3(0, y - 0.012, zBack - 0.004);
    ribbon([
      l,
      new THREE.Vector3(sL * 0.09, y - 0.004, chest.z - 0.012),
      new THREE.Vector3(sL * (halfW + 0.012), y - 0.012, zBack),
      mid,
      new THREE.Vector3(sR * (halfW + 0.012), y - 0.012, zBack),
      new THREE.Vector3(sR * 0.09, y - 0.004, chest.z - 0.012),
      r,
]);
    // 手上那一小圈（抓住带子）
    for (const h of [l, r]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.011, 8, 18), bandMat);
      ring.position.copy(h);
      ring.lookAt(h.clone().add(new THREE.Vector3(0, 0, 1)));
      bandGroup.add(ring);
      bandMeshes.push(ring);
    }
  }
}

function disposeModel() {
  if (!rig.model) return;
  scene.remove(rig.model);
  rig.model.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  rig.model = null;
  rig.bones = {};
  rig.meshes = [];
  rig.bodyMats = [];
  rig.bind.clear();
  rig._flip = null;
  clearBand();
}

let currentEx = 'seated-press';
let currentModel = new URLSearchParams(location.search).get('model') || 'casual';
let startTime = performance.now();
const loader = new GLTFLoader();

function loadModel(key) {
  const meta = MODELS[key];
  currentModel = key;
  disposeModel();
  document.getElementById('loading')?.remove();
  const tip = document.createElement('div');
  tip.id = 'loading';
  tip.textContent = '正在加载 ' + meta.label + '…';
  stage.appendChild(tip);
  loader.load(meta.file, (gltf) => {
    const model = gltf.scene;
    rig.model = model;

    model.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        rig.meshes.push(o);
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || rig.bodyMats.includes(m)) continue;
          if (meta.tint && m.color) m.color.set(meta.tint);
          rig.bodyMats.push(m);
          m.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, glow, BODY_COLORS);
            shader.vertexShader = MUSCLE_VERT + shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n  vPri = aPri;\n  vSec = aSec;\n  vReg = aReg;',
            );
            shader.fragmentShader = MUSCLE_FRAG + shader.fragmentShader.replace(
              '#include <color_fragment>',
              '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, uSecColor, clamp(vSec * uSecAmt * 0.85, 0.0, 1.0));\n  diffuseColor.rgb = mix(diffuseColor.rgb, uPriColor, clamp(vPri * uPriAmt * 0.85, 0.0, 1.0));',
            ).replace(
              '#include <emissivemap_fragment>',
              '#include <emissivemap_fragment>\n  totalEmissiveRadiance += (uPriColor * vPri * uPriAmt + uSecColor * vSec * uSecAmt) * 0.3;',
            );
          };
          m.needsUpdate = true;
        }

        // 外描边：背面壳沿法线外扩一圈，让白模在浅底上有轮廓
        if (o.isSkinnedMesh && o.skeleton && o.geometry?.attributes?.normal) {
          o.geometry.computeBoundingBox();
          const _bb = o.geometry.boundingBox;
          const _t = Math.max(1e-5, (_bb.max.y - _bb.min.y) * 0.007).toFixed(5);
          const om = new THREE.MeshBasicMaterial({ color: '#3F4A41', side: THREE.BackSide });
          om.onBeforeCompile = (sh) => {
            sh.vertexShader = sh.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n  transformed += normalize(normal) * ' + _t + ';',
            );
          };
          const ol = new THREE.SkinnedMesh(o.geometry, om);
          ol.bind(o.skeleton, o.bindMatrix);
          ol.position.copy(o.position);
          ol.quaternion.copy(o.quaternion);
          ol.scale.copy(o.scale);
          ol.frustumCulled = false;
          ol.renderOrder = -1;
          o.parent.add(ol);
        }
      }
    });

    model.updateMatrixWorld(true);
    rig.bones = resolveBones();

    // 归一化尺寸
    const bbox = new THREE.Box3().setFromObject(model);
    const h = bbox.max.y - bbox.min.y;
    const s = meta.height / h;
    model.scale.setScalar(s);
    model.position.y = -bbox.min.y * s;
    model.position.x = 0;

    scene.add(model);
    model.updateMatrixWorld(true);
    classifyMuscles();  // 只保留肌群高亮，不给素模上色

    // 量一下骨骼长度，用来摆椅子和姿势
    const P = (b) => b.getWorldPosition(new THREE.Vector3());
    if (rig.bones.thighL) {
      rig.lengths.thigh = P(rig.bones.shinL || rig.bones.thighL).distanceTo(P(rig.bones.thighL));
      rig.lengths.shin = (rig.bones.footL ? P(rig.bones.footL) : new THREE.Vector3()).distanceTo(P(rig.bones.shinL || rig.bones.thighL));
    }
    tip.remove();
    buildBar();
    buildModelBar();
    applyExercise(currentEx);
    fitCamera();
    animate();
  }, undefined, (err) => {
    tip.textContent = '模型加载失败：' + (err?.message || err);
  });
}

/* ---------------- 选中动作 ---------------- */
function applyExercise(id) {
  currentEx = id;
  const ex = EX[id];
  document.getElementById('exName').textContent = ex.name;
  document.getElementById('exMeta').textContent = ex.meta;
  if (!rig.model) return;

  // 摆好静止姿势，脚落地
  poseAt(ex, 0);
  rig.model.position.y -= poseBounds().minY;
  // 坐姿：不做重心平移（没有椅子，但姿势仍是坐着）
  rig.model.updateMatrixWorld(true);
  poseAt(ex, 0);
  const hip = rig.bones.hips.getWorldPosition(new THREE.Vector3());
  const legLen = (rig.lengths.thigh || 0.42) + (rig.lengths.shin || 0.42);
  clearChair(); // 3D 样张不画椅子，但姿势仍是坐姿
  paintMuscles(id);
  for (const m of rig.bodyMats) m.needsUpdate = true;
  updateBand(ex);
  for (const b of document.querySelectorAll('#bar button')) b.classList.toggle('on', b.dataset.ex === id);
  fitCamera(); // 站姿比坐姿高，换动作后重新取景
  startTime = performance.now();
}

function poseBounds() {
  const B = rig.bones;
  const v = new THREE.Vector3();
  const pts = [];
  const add = (b, dy = 0) => { if (b) pts.push(b.getWorldPosition(v.clone()).y + dy); };
  add(B.footL, -0.05); add(B.footR, -0.05);
  add(B.head, 0.14); add(B.handL, 0.04); add(B.handR, 0.04);
  if (!pts.length) return { minY: 0, maxY: 1.6 };
  return { minY: Math.min(...pts), maxY: Math.max(...pts) };
}

function footLowest() {
  const f = rig.bones;
  const pts = [f.footL, f.footR].filter(Boolean).map((b) => b.getWorldPosition(new THREE.Vector3()));
  if (!pts.length) return 0;
  return Math.min(...pts.map((p) => p.y)) - 0.03;
}

/* ---------------- UI ---------------- */
function buildBar() {
  const bar = document.getElementById('bar');
  if (bar.dataset.built) return;
  bar.dataset.built = '1';
  bar.innerHTML = Object.entries(EX)
    .map(([id, ex]) => `<button data-ex="${id}">${ex.name}</button>`)
    .join('');
  bar.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-ex]');
    if (btn) applyExercise(btn.dataset.ex);
  });
}

function buildModelBar() {
  const bar = document.getElementById('models');
  bar.innerHTML = Object.entries(MODELS)
    .map(([id, m]) => `<button data-model="${id}" class="${id === currentModel ? 'on' : ''}">${m.label}</button>`)
    .join('');
  bar.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-model]');
    if (!btn) return;
    for (const b of bar.querySelectorAll('button')) b.classList.toggle('on', b === btn);
    loadModel(btn.dataset.model);
  });
}

const VIEWS = { front: 0, quarter: 40, side: 90, back: 180 };
let camGoal = null;
let camRadius = 3.45;
let currentView = 'quarter';
function setView(name) {
  currentView = name;
  for (const b of document.querySelectorAll('#views button')) b.classList.toggle('on', b.dataset.view === name);
  const az = THREE.MathUtils.degToRad(VIEWS[name] ?? 40);
  const radius = camRadius;
  camGoal = new THREE.Vector3(Math.sin(az) * radius, controls.target.y + 0.22, Math.cos(az) * radius);
  camera.position.copy(camGoal);
  camGoal = null;
  controls.update();
}
document.getElementById('views').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-view]');
  if (b) setView(b.dataset.view);
});
setView('quarter');

function fitCamera() {
  const pb = poseBounds();
  const cy = (pb.minY + pb.maxY) / 2;
  const h = pb.maxY - pb.minY;
  const fov = (camera.fov * Math.PI) / 180;
  camRadius = (h / (2 * Math.tan(fov / 2))) * 1.92;
  controls.target.set(0, cy - h * 0.04, 0);
  setView(currentView);
}

/* ---------------- 循环 ---------------- */
let lastTick = 0;
function tick() {
  lastTick = performance.now();
  const ex = EX[currentEx];
  if (rig.model && ex) {
    const t = (window.__t != null) ? window.__t : ((performance.now() - startTime) / 2800) % 1;
    poseAt(ex, t);
    updateBand(ex);
  }
  if (camGoal) {
    camera.position.lerp(camGoal, 0.12);
    if (camera.position.distanceTo(camGoal) < 0.02) camGoal = null;
  }
  controls.update();
  renderer.render(scene, camera);
}
function animate() {
  requestAnimationFrame(animate);
  tick();
}
setInterval(() => { if (performance.now() - lastTick > 200) tick(); }, 60);

function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

window.__errs = [];
window.addEventListener('unhandledrejection', (e) => {
  const t = String((e.reason && e.reason.stack) || e.reason).slice(0, 700);
  if (!window.__errs.includes(t)) window.__errs.push(t);
});
window.addEventListener('error', (e) => {
  const t = e.error ? String(e.error.stack).slice(0, 700) : String(e.message);
  if (!window.__errs.includes(t)) window.__errs.push(t);
});
window.__r = { renderer, scene, camera, THREE };
window.__ex = applyExercise;
window.__view = setView;
window.__model = (k) => loadModel(k);
window.__dbg = () => ({
  errs: window.__errs.slice(0, 3),
  model: currentModel,
  ex: currentEx,
  bones: Object.keys(rig.bones).length,
  meshes: rig.meshes.length,
  tris: renderer.info.render.triangles,
});
window.__bones = () => Object.entries(rig.bones).map(([k,b]) => k + '=' + b.name).join(' | ');
window.__hands = () => [rig.bones.handL, rig.bones.handR].map((b) => { const v = b.getWorldPosition(new THREE.Vector3()); return v.toArray().map((x) => x.toFixed(2)).join(','); }).join('  |  ');
window.__mus = () => rig.bodyMats.map((m) => (m.userData.pri || 0) + '/' + (m.userData.sec || 0)).join(' ; ') + ' | meshes=' + rig.meshes.length + ' mats=' + rig.bodyMats.length;
window.__mus2 = () => rig.meshes.map((m) => { const a = m.geometry.attributes.aPri; if (!a) return 'none'; let mx = 0; for (const x of a.array) if (x > mx) mx = x; return a.count + ':' + mx.toFixed(2) + '/' + (m.material.name || '?'); }).join(' ; ');
window.__dbgMus = () => { const m = rig.meshes[0]; const g = m.geometry; g.computeBoundingBox(); const bb = g.boundingBox; const l = rig.bind.get(m) || []; return JSON.stringify({ meshes: rig.meshes.length, bindN: l.length, sample: l.slice(0,3).map(x=>[x.group, +x.radius.toFixed(3), x.p.toArray().map(v=>+v.toFixed(2))]), bbox: [bb.min.toArray().map(v=>+v.toFixed(2)), bb.max.toArray().map(v=>+v.toFixed(2))], aPri: !!m.geometry.attributes.aPri }); };
window.__probeV = () => { const m = rig.meshes[1] || rig.meshes[0]; const T = THREE; const v0 = new T.Vector3().fromBufferAttribute(m.geometry.attributes.position, 0); const v1 = v0.clone(); if (m.applyBoneTransform) m.applyBoneTransform(0, v1); const v2 = v1.clone().applyMatrix4(m.matrixWorld); const sc = new T.Vector3(); m.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), sc); const w = (n) => { const b = rig.bones[n]; return b ? b.getWorldPosition(new T.Vector3()).toArray().map(x=>+x.toFixed(2)) : null; }; return JSON.stringify({ local: v0.toArray().map(x=>+x.toFixed(2)), skinned: v1.toArray().map(x=>+x.toFixed(2)), world: v2.toArray().map(x=>+x.toFixed(2)), scale: sc.toArray().map(x=>+x.toFixed(3)), hips: w('hips'), head: w('head'), chest: w('chest'), skinnedMesh: !!m.isSkinnedMesh }); };
window.__skin = () => JSON.stringify(rig.meshes.map(m => ({ name: m.name, skinned: !!m.isSkinnedMesh, bones: m.skeleton ? m.skeleton.bones.length : 0, hasSkinIndex: !!m.geometry.attributes.skinIndex, count: m.geometry.attributes.position.count, handInSkel: m.skeleton ? m.skeleton.bones.some(b => /LeftHand$/.test(b.name)) : false })));
window.__hideBody = (v) => { rig.model.visible = !v; };
window.__side = () => ['shoulderL','shoulderR','armL','armR','foreL','foreR','handL','handR'].map((k) => k + '=' + (rig.bones[k] ? rig.bones[k].getWorldPosition(new THREE.Vector3()).x.toFixed(2) : '?')).join(' ');
window.__joints = () => ['shoulderL','armL','foreL','handL','chest','hips'].map((k) => { const p = rig.bones[k].getWorldPosition(new THREE.Vector3()); return k + '=' + [p.x,p.y,p.z].map((n) => n.toFixed(2)).join(','); }).join(' | ');
window.__bmap = () => Object.entries(rig.bones).map(([k, b]) => k + '=' + b.name).join(' ');
window.__size = () => { const bb = new THREE.Box3().setFromObject(rig.model); return 'h=' + (bb.max.y - bb.min.y).toFixed(2) + ' scale=' + rig.model.scale.x.toFixed(3) + ' minY=' + bb.min.y.toFixed(2) + ' maxY=' + bb.max.y.toFixed(2); };
window.__ba = () => rig.bones.armL;
window.__setup = () => loadModel(currentModel);

loadModel(currentModel);