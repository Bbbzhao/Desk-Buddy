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
  pltchar: { file: '/models/platformer-character.glb', label: '平台跳跃主角', height: 1.5 },
  plthuman: { file: '/models/platformer-humanoid.glb', label: '平台跳跃人形', height: 1.5 },
};


/* ---------------- 场景 ---------------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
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

scene.add(new THREE.HemisphereLight('#FFFFFF', '#DCE4D8', 2.2));
const key = new THREE.DirectionalLight('#FFFFFF', 2.6);
key.position.set(2.2, 3.8, 2.8);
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
const fill = new THREE.DirectionalLight('#E8F4DC', 0.9);
fill.position.set(-2.6, 1.6, 1.4);
scene.add(fill);
const rim = new THREE.DirectionalLight('#DFF0FF', 0.7);
rim.position.set(-1.4, 2.2, -2.6);
scene.add(rim);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(9, 64),
  new THREE.MeshStandardMaterial({ color: '#EFF3EB', roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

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
function buildChair(seatY, scale = 1) {
  clearChair();
  const w = 0.46 * scale;
  const d = 0.42 * scale;
  part(w, 0.055 * scale, d, 0, seatY, 0.0);
  part(w - 0.03 * scale, 0.03 * scale, d - 0.03 * scale, 0, seatY + 0.042 * scale, 0.0);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    part(0.04 * scale, seatY, 0.04 * scale, x * (w / 2 - 0.035), seatY / 2, z * (d / 2 - 0.045));
  }
  // 一圈横撑，让凳子不像四根棍子
  part(w - 0.06 * scale, 0.028 * scale, 0.028 * scale, 0, seatY * 0.42, d / 2 - 0.045);
  part(w - 0.06 * scale, 0.028 * scale, 0.028 * scale, 0, seatY * 0.42, -d / 2 + 0.045);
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
  const get = (n) => B[n] && B[n].getWorldPosition(new THREE.Vector3());
  const mid = (n1, n2, off = new THREE.Vector3()) => {
    const pa = get(n1); const pc = get(n2);
    if (!pa || !pc) return null;
    return pa.add(pc).multiplyScalar(0.5).add(off);
  };
  const out = [];
  const add = (group, point, radius) => { if (point) out.push({ group, point, radius }); };
  add('chest', mid('chest', 'neck', new THREE.Vector3(0, 0, 0.035)), 0.16);
  add('abs', mid('spine', 'chest', new THREE.Vector3(0, 0, 0.04)), 0.14);
  add('obliques', mid('spine', 'chest', new THREE.Vector3(0.09, 0, 0.015)), 0.09);
  add('obliques', mid('spine', 'chest', new THREE.Vector3(-0.09, 0, 0.015)), 0.09);
  add('traps', mid('neck', 'chest', new THREE.Vector3(0, 0.05, -0.02)), 0.1);
  add('lower-back', mid('spine', 'hips', new THREE.Vector3(0, 0.02, -0.07)), 0.11);
  for (const s of ['L', 'R']) {
    const sx = s === 'L' ? 1 : -1;
    add('front-delts', mid('arm' + s, 'shoulder' + s, new THREE.Vector3(0, 0, 0.05)), 0.075);
    add('rear-delts', mid('arm' + s, 'shoulder' + s, new THREE.Vector3(0, 0, -0.05)), 0.075);
    add('biceps', mid('arm' + s, 'fore' + s, new THREE.Vector3(0, 0, 0.03)), 0.07);
    add('triceps', mid('arm' + s, 'fore' + s, new THREE.Vector3(0, 0, -0.03)), 0.07);
    add('forearms', mid('fore' + s, 'hand' + s), 0.07);
    add('lats', mid('chest', 'arm' + s, new THREE.Vector3(-sx * 0.02, -0.04, -0.06)), 0.1);
    add('glutes', mid('thigh' + s, 'hips', new THREE.Vector3(0, -0.02, -0.06)), 0.09);
    add('quads', mid('thigh' + s, 'shin' + s, new THREE.Vector3(0, 0, 0.025)), 0.12);
    add('hamstrings', mid('thigh' + s, 'shin' + s, new THREE.Vector3(0, 0, -0.04)), 0.1);
    add('calves', mid('shin' + s, 'foot' + s), 0.09);
  }
  return out;
}

function cacheBindAnchors() {
  const anchors = muscleAnchors(rig.bones);
  rig.model.updateMatrixWorld(true);
  for (const mesh of rig.meshes) {
    const inv = mesh.matrixWorld.clone().invert();
    const sc = new THREE.Vector3();
    mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    const k = (Math.abs(sc.x) + Math.abs(sc.y) + Math.abs(sc.z)) / 3 || 1;
    rig.bind.set(mesh, anchors.map((it) => ({
      group: it.group,
      radius: it.radius / k,
      p: it.point.clone().applyMatrix4(inv),
    })));
  }
}

const MUSCLE_VERT = 'attribute float aPri;\nattribute float aSec;\nvarying float vPri;\nvarying float vSec;\n';
const MUSCLE_FRAG = 'uniform vec3 uPriColor;\nuniform vec3 uSecColor;\nuniform float uPriAmt;\nuniform float uSecAmt;\nvarying float vPri;\nvarying float vSec;\n';
const glow = {
  uPriColor: { value: new THREE.Color('#FF4B4B') },
  uSecColor: { value: new THREE.Color('#FFC800') },
  uPriAmt: { value: 0.5 },
  uSecAmt: { value: 0.3 },
};

function paintMuscles(name) {
  const ex = EX[name];
  if (!ex) return;
  const pri = ex.primary || [];
  const sec = ex.secondary || [];
  for (const mesh of rig.meshes) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const local = rig.bind.get(mesh) || [];
    const aPri = new Float32Array(pos.count);
    const aSec = new Float32Array(pos.count);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      let best = 0;
      let bestName = '';
      for (const it of local) {
        const d = v.distanceTo(it.p);
        if (d > it.radius) continue;
        const m = THREE.MathUtils.smoothstep(it.radius - d, 0, it.radius * 0.75);
        if (m > best) { best = m; bestName = it.group; }
      }
      if (!best) continue;
      if (pri.includes(bestName)) aPri[i] = best;
      else if (sec.includes(bestName)) aSec[i] = best;
    }
    geo.setAttribute('aPri', new THREE.BufferAttribute(aPri, 1));
    geo.setAttribute('aSec', new THREE.BufferAttribute(aSec, 1));
  }
}

/* ---------------- 动作参数（世界方向，角色朝 +Z） ---------------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SEATED = {
  spine: [V(0, 1, 0.05), V(0, 1, 0.05)],
  chest: [V(0, 1, 0.04), V(0, 1, 0.04)],
  upperL: [V(0.26, -1, 0.12), V(0.26, -1, 0.12)],
  foreL: [V(0.16, -0.5, 0.86), V(0.16, -0.5, 0.86)],
  thighL: [V(0.1, -0.06, 1), V(0.1, -0.06, 1)],
  shinL: [V(0, -1, 0.06), V(0, -1, 0.06)],
  footL: [V(0, -0.25, 1), V(0, -0.25, 1)],
};

const EX = {
  'seated-press': {
    name: '坐姿推胸', meta: '胸大肌 · 三角肌前束 · 肱三头肌',
    primary: ['chest'], secondary: ['front-delts', 'triceps'],
    band: { type: 'back', y: 0.62 },
    from: { ...SEATED },
    to: {
      ...SEATED,
      upperL: [V(0.55, -0.2, 0.6), V(0.5, -0.16, 0.6)],
      foreL: [V(0.12, 0.02, 1), V(0.12, 0.02, 1)],
    },
  },
  'seated-row': {
    name: '坐姿划船', meta: '背阔肌 · 斜方肌 · 肱二头肌',
    primary: ['lats'], secondary: ['traps', 'rear-delts', 'biceps'],
    band: { type: 'feet' },
    from: { ...SEATED },
    to: {
      ...SEATED,
      spine: [V(0, 1, -0.03), V(0, 1, -0.03)],
      upperL: [V(0.18, -0.5, -0.4), V(0.18, -0.5, -0.4)],
      foreL: [V(0.08, -0.06, -0.95), V(0.08, -0.06, -0.95)],
    },
  },
  'seated-crunch': {
    name: '坐姿卷腹', meta: '腹直肌 · 腹斜肌',
    primary: ['abs'], secondary: ['obliques'],
    band: { type: 'feet', lift: 0.02 },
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
};

/* ---------------- 摆姿势 ---------------- */
function aim(bone, child, dir) {
  if (!bone || !child) return;
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  bone.getWorldPosition(p0);
  child.getWorldPosition(p1);
  const from = p1.sub(p0);
  if (from.lengthSq() < 1e-9) return;
  from.normalize();
  const to = dir.clone().normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(from, to);
  const worldQ = bone.getWorldQuaternion(new THREE.Quaternion());
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parentQ.invert().multiply(delta.multiply(worldQ)));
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
}

/* ---------------- 弹力带 ---------------- */
const bandMat = new THREE.MeshStandardMaterial({ color: '#7FB33A', roughness: 0.5, metalness: 0.04 });
const bandGroup = new THREE.Group();
scene.add(bandGroup);
let bandMeshes = [];
function clearBand() {
  for (const m of bandMeshes) { bandGroup.remove(m); m.geometry.dispose(); }
  bandMeshes = [];
}
function strand(points) {
  const r = points.r || 0.011;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const d = b.clone().sub(a);
    const len = d.length();
    if (len < 1e-5) continue;
    const geo = new THREE.CylinderGeometry(r, r, len, 10, 1, true);
    const m = new THREE.Mesh(geo, bandMat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    bandGroup.add(m);
    bandMeshes.push(m);
    const j = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), bandMat);
    j.position.copy(b);
    bandGroup.add(j);
    bandMeshes.push(j);
  }
}

function updateBand(ex) {
  if (!rig.bones.handL) return;
  clearBand();
  const l = rig.bones.handL.getWorldPosition(new THREE.Vector3());
  const r = rig.bones.handR.getWorldPosition(new THREE.Vector3());
  const cfg = ex.band;
  if (!cfg) return;
  if (cfg.type === 'feet') {
    const B = rig.bones;
    const fL = B.footL.getWorldPosition(new THREE.Vector3());
    const fR = B.footR.getWorldPosition(new THREE.Vector3());
    const a = fL.clone().add(fR).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.04, 0.10));
    const midL = l.clone().lerp(a, 0.5).add(new THREE.Vector3(0.02, 0, 0.03));
    const midR = r.clone().lerp(a, 0.5).add(new THREE.Vector3(-0.02, 0, 0.03));
    strand([l, midL, a]);
    strand([r, midR, a]);
  } else if (cfg.type === 'anchor') {
    const a = new THREE.Vector3(...cfg.at);
    const midL = l.clone().lerp(a, 0.5).add(new THREE.Vector3(0, 0.02, 0));
    const midR = r.clone().lerp(a, 0.5).add(new THREE.Vector3(0, 0.02, 0));
    strand([l, midL, a]);
    strand([r, midR, a]);
  } else {
    // 每只手各一条：先绕到体侧，再贴着后背汇合
    const B = rig.bones;
    const chest = B.chest.getWorldPosition(new THREE.Vector3());
    const shL = B.shoulderL.getWorldPosition(new THREE.Vector3());
    const shR = B.shoulderR.getWorldPosition(new THREE.Vector3());
    const y = (l.y + r.y) * 0.5 + 0.02;
    const gap = Math.max(0.32, Math.abs(shL.x) * 3.2);
    const bk = new THREE.Vector3(0, y - 0.01, chest.z - (cfg.depth || 0.22));
    const path = (h, sx) => {
      const x = gap * sx;
      return [
        h,
        new THREE.Vector3(x, y + 0.02, chest.z + 0.10),
        new THREE.Vector3(x * 0.98, y - 0.02, chest.z - 0.18),
        new THREE.Vector3(0, y - 0.03, chest.z - 0.28),
      ];
    };
    strand(path(r, Math.sign(r.x) || -1));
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
          rig.bodyMats.push(m);
          m.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, glow);
            shader.vertexShader = MUSCLE_VERT + shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n  vPri = aPri;\n  vSec = aSec;',
            );
            shader.fragmentShader = MUSCLE_FRAG + shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uPriColor * vPri * uPriAmt + uSecColor * vSec * uSecAmt;',
            );
          };
          m.needsUpdate = true;
        }
      }
    });

    model.updateMatrixWorld(true);
    rig.bones = resolveBones();
    cacheBindAnchors();

    // 归一化尺寸
    const bbox = new THREE.Box3().setFromObject(model);
    const h = bbox.max.y - bbox.min.y;
    const s = meta.height / h;
    model.scale.setScalar(s);
    model.position.y = -bbox.min.y * s;
    model.position.x = 0;

    scene.add(model);
    model.updateMatrixWorld(true);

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
  const footY = footLowest();
  rig.model.position.y -= footY;
  rig.model.updateMatrixWorld(true);
  poseAt(ex, 0);
  const hipsY = rig.bones.hips.getWorldPosition(new THREE.Vector3()).y;
  buildChair(hipsY - 0.07, Math.max(0.92, hipsY * 1.9));
  paintMuscles(id);
  for (const m of rig.bodyMats) m.needsUpdate = true;
  updateBand(ex);
  for (const b of document.querySelectorAll('#bar button')) b.classList.toggle('on', b.dataset.ex === id);
  startTime = performance.now();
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
function setView(name) {
  for (const b of document.querySelectorAll('#views button')) b.classList.toggle('on', b.dataset.view === name);
  const az = THREE.MathUtils.degToRad(VIEWS[name] ?? 40);
  const radius = 3.45;
  camGoal = new THREE.Vector3(Math.sin(az) * radius, controls.target.y + 0.34, Math.cos(az) * radius);
}
document.getElementById('views').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-view]');
  if (b) setView(b.dataset.view);
});
setView('quarter');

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
window.__hideBody = (v) => { rig.model.visible = !v; };
window.__side = () => ['shoulderL','shoulderR','armL','armR','foreL','foreR','handL','handR'].map((k) => k + '=' + (rig.bones[k] ? rig.bones[k].getWorldPosition(new THREE.Vector3()).x.toFixed(2) : '?')).join(' ');
window.__joints = () => ['shoulderL','armL','foreL','handL','chest','hips'].map((k) => { const p = rig.bones[k].getWorldPosition(new THREE.Vector3()); return k + '=' + [p.x,p.y,p.z].map((n) => n.toFixed(2)).join(','); }).join(' | ');
window.__setup = () => loadModel(currentModel);

loadModel(currentModel);