// VRM（VRoid 风格）样张：three-vrm 加载 + 同一套「关节方向」摆姿势
// 只为对比，不是正式页面。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#F2F4EF');

const camera = new THREE.PerspectiveCamera(32, stage.clientWidth / stage.clientHeight, 0.05, 60);
camera.position.set(1.6, 1.5, 3.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.2;
controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.52;
controls.target.set(0, 0.75, 0);

scene.add(new THREE.HemisphereLight('#ffffff', '#dfe6d8', 1.5));
const key = new THREE.DirectionalLight('#fff6e8', 2.1);
key.position.set(2.4, 4.2, 3.2);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 12;
key.shadow.camera.left = -2;
key.shadow.camera.right = 2;
key.shadow.camera.top = 2.5;
key.shadow.camera.bottom = -1;
scene.add(key);
const rim = new THREE.DirectionalLight('#e8f2ff', 0.85);
rim.position.set(-3, 2, -2.5);
scene.add(rim);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(3.6, 64),
  new THREE.MeshStandardMaterial({ color: '#EDEFE9', roughness: 1 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

/* ---------------- 凳子 ---------------- */
const stoolMat = new THREE.MeshStandardMaterial({ color: '#F7F8F6', roughness: 0.72, metalness: 0.02 });
function part(w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoolMat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
function buildStool(seatY) {
  const w = 0.44;
  const d = 0.4;
  part(w, 0.05, d, 0, seatY, 0.1);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    part(0.038, seatY, 0.038, x * (w / 2 - 0.03), seatY / 2, 0.1 + z * (d / 2 - 0.04));
  }
}

/* ---------------- 动作参数（和 proto3d.js 同一套，角色朝 +Z） ---------------- */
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
    name: '坐姿推胸',
    meta: '胸大肌 · 三角肌前束 · 肱三头肌',
    band: 'back',
    from: { ...SEATED },
    to: {
      ...SEATED,
      upperL: [V(0.55, -0.2, 0.6), V(0.5, -0.16, 0.6)],
      foreL: [V(0.12, 0.02, 1), V(0.12, 0.02, 1)],
    },
  },
  'seated-row': {
    name: '坐姿划船',
    meta: '背阔肌 · 斜方肌 · 肱二头肌',
    band: 'feet',
    from: {
      ...SEATED,
      upperL: [V(0.22, -0.55, 0.8), V(0.22, -0.55, 0.8)],
      foreL: [V(0.1, -0.1, 1), V(0.1, -0.1, 1)],
    },
    to: {
      ...SEATED,
      spine: [V(0, 1, -0.03), V(0, 1, -0.03)],
      upperL: [V(0.18, -0.5, -0.4), V(0.18, -0.5, -0.4)],
      foreL: [V(0.08, -0.06, -0.95), V(0.08, -0.06, -0.95)],
    },
  },
  'seated-crunch': {
    name: '坐姿卷腹',
    meta: '腹直肌 · 腹斜肌',
    band: 'feet',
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

/* ---------------- 骨骼 ---------------- */
const BONES = {
  hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head',
  armL: 'leftUpperArm', armR: 'rightUpperArm',
  foreL: 'leftLowerArm', foreR: 'rightLowerArm',
  handL: 'leftHand', handR: 'rightHand',
  thighL: 'leftUpperLeg', thighR: 'rightUpperLeg',
  shinL: 'leftLowerLeg', shinR: 'rightLowerLeg',
  footL: 'leftFoot', footR: 'rightFoot',
  toeL: 'leftToes', toeR: 'rightToes',
};

let vrm = null;
window.__vrm = null;
let exId = 'seated-press';
let t = 0;
let playing = true;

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

function poseAt(id, tt) {
  if (!vrm) return;
  const ex = EX[id];
  const B = {};
  for (const [k, name] of Object.entries(BONES)) {
    B[k] = vrm.humanoid.getNormalizedBoneNode(name);
  }
  // 三角波：0 静止 → 0.5 峰值 → 1 静止
  const e = tt < 0.5 ? tt * 2 : (1 - tt) * 2;
  const ease = e * e * (3 - 2 * e);
  const pick = (key, mirror) => {
    const alt = key.endsWith('L') ? key.slice(0, -1) + 'R' : key.slice(0, -1) + 'L';
    const k2 = ex.to[key] || ex.from[key] ? key : alt;
    const p = (ex.from[k2] || ex.to[k2])[0].clone();
    const q = (ex.to[k2] || ex.from[k2])[1];
    const v = p.lerp(q, ease);
    if (mirror) v.x *= -1;
    return v;
  };
  const mirrorOf = (boneKey) => {
    const b = B[boneKey];
    return b ? b.getWorldPosition(new THREE.Vector3()).x < 0 : false;
  };

  aim(B.spine, B.chest, pick('spine'));
  aim(B.chest, B.neck, pick('chest'));
  aim(B.armL, B.foreL, pick('upperL', mirrorOf('armL')));
  aim(B.foreL, B.handL, pick('foreL', mirrorOf('foreL')));
  aim(B.armR, B.foreR, pick('upperL', mirrorOf('armR')));
  aim(B.foreR, B.handR, pick('foreL', mirrorOf('foreR')));
  aim(B.thighL, B.shinL, pick('thighL', mirrorOf('thighL')));
  aim(B.shinL, B.footL, pick('shinL', mirrorOf('shinL')));
  aim(B.thighR, B.shinR, pick('thighR', mirrorOf('thighR')));
  aim(B.shinR, B.footR, pick('shinR', mirrorOf('shinR')));
  aim(B.footL, B.toeL || B.footL, pick('footL', mirrorOf('footL')));
  aim(B.footR, B.toeR || B.footR, pick('footR', mirrorOf('footR')));
  vrm.humanoid.update();
}

/* ---------------- 弹力带 ---------------- */
const bandMat = new THREE.MeshStandardMaterial({ color: '#7FB33A', roughness: 0.55, metalness: 0.05 });
const bandGroup = new THREE.Group();
scene.add(bandGroup);
function clearBand() {
  while (bandGroup.children.length) {
    const c = bandGroup.children.pop();
    c.geometry?.dispose();
  }
}
function strand(points, r = 0.009) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const d = b.clone().sub(a);
    const len = d.length();
    if (len < 1e-5) continue;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10, 1, true), bandMat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    bandGroup.add(m);
  }
}
function updateBand(id) {
  clearBand();
  if (!vrm) return;
  const g = (name) => vrm.humanoid.getNormalizedBoneNode(name)?.getWorldPosition(new THREE.Vector3());
  const l = g('leftHand');
  const r = g('rightHand');
  if (!l || !r) return;
  const kind = EX[id].band;
  const head = g('head');
  const footY = Math.min(g('leftFoot').y, g('rightFoot').y);
  const k = Math.max(0.8, (head.y - footY) / 1.7);
  if (kind === 'back') {
    const chest = g('chest');
    const y = (l.y + r.y) / 2 + 0.02;
    const gap = 0.19 * k;
    const bk = new THREE.Vector3(0, y - 0.02, chest.z - 0.16 * k);
    for (const [h, sx] of [[l, Math.sign(l.x) || 1], [r, Math.sign(r.x) || -1]]) {
      strand([h, new THREE.Vector3(gap * sx, y + 0.01, chest.z + 0.02), new THREE.Vector3(gap * sx * 0.8, y - 0.01, chest.z - 0.1 * k), bk], 0.007 * k);
    }
  } else {
    const kk2 = Math.max(0.8, (g('head').y - Math.min(g('leftFoot').y, g('rightFoot').y)) / 1.7);
    const a = g('leftFoot').clone().add(g('rightFoot')).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.04, 0.1));
    strand([l, l.clone().lerp(a, 0.5).add(new THREE.Vector3(0.02, 0, 0.03)), a], 0.007 * kk2);
    strand([r, r.clone().lerp(a, 0.5).add(new THREE.Vector3(-0.02, 0, 0.03)), a], 0.007 * kk2);
  }
}

/* ---------------- 视图 ---------------- */
const VIEWS = { front: 0, quarter: 40, side: 90, back: 180 };
let camGoal = null;
let camRadius = 2.6;
let currentView = 'quarter';
function setView(name) {
  currentView = name;
  for (const b of document.querySelectorAll('#views button')) b.classList.toggle('on', b.dataset.view === name);
  const az = THREE.MathUtils.degToRad(VIEWS[name] ?? 40);
  camGoal = new THREE.Vector3(Math.sin(az) * camRadius, controls.target.y + 0.12, Math.cos(az) * camRadius);
}
function fitCamera() {
  const g = (n) => vrm?.humanoid.getNormalizedBoneNode(n)?.getWorldPosition(new THREE.Vector3());
  const head = g('head');
  const fl = g('leftFoot');
  const fr = g('rightFoot');
  const minY = Math.min(fl?.y ?? 0, fr?.y ?? 0) - 0.05;
  const maxY = (head?.y ?? 1.2) + 0.16;
  const h = maxY - minY;
  const fov = (camera.fov * Math.PI) / 180;
  camRadius = (h / (2 * Math.tan(fov / 2))) * 1.45;
  controls.target.set(0, minY + h * 0.46, 0);
  setView(currentView);
}

/* ---------------- 加载 ---------------- */
const MODELS = {
  sampleA: { file: '/models/AvatarSample_A.vrm', label: 'VRoid 官方样例 A（15MB）' },
};
const loader = new GLTFLoader();
loader.register((parser) => new VRMLoaderPlugin(parser));

function loadModel(key) {
  const meta = MODELS[key];
  const tip = document.getElementById('loading') || document.createElement('div');
  tip.id = 'loading';
  tip.textContent = '正在加载 ' + meta.label + '…';
  stage.appendChild(tip);
  loader.load(meta.file, (gltf) => {
    tip.remove();
    const v = gltf.userData.vrm;
    window.__vrm = v; window.THREE = THREE;
    if (vrm) {
      scene.remove(vrm.scene);
      VRMUtils.deepDispose(vrm.scene);
    }
    vrm = v;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);           // 0.x 的模型朝向统一成 +Z
    vrm.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });
    scene.add(vrm.scene);

    // 摆好坐姿再把脚放地上
    t = 0;
    poseAt(exId, 0);
    const g = (n) => vrm.humanoid.getNormalizedBoneNode(n).getWorldPosition(new THREE.Vector3());
    const footY = Math.min(g('leftFoot').y, g('rightFoot').y) - 0.05;
    vrm.scene.position.y -= footY;
    vrm.scene.updateMatrixWorld(true);
    poseAt(exId, 0);
    const hipsY = g('hips').y;
    buildStool(hipsY - 0.06);
    fitCamera();
    updateBand(exId);
    document.getElementById('tips').textContent = meta.label + ' · ' + (vrm.meta?.title || 'VRM') + ' · 骨骼 ' + countBones(vrm.scene) + ' 根';
  }, undefined, (err) => {
    tip.textContent = '加载失败：' + (err?.message || err);
  });
}
function countBones(root) {
  let n = 0;
  root.traverse((o) => { if (o.isBone) n++; });
  return n;
}

/* ---------------- 循环 ---------------- */
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (playing && vrm) {
    t = (t + dt / 5.6) % 1;
    poseAt(exId, t);
    updateBand(exId);
  }
  vrm?.update(dt);
  if (camGoal) {
    camera.position.lerp(camGoal, 0.14);
    if (camera.position.distanceTo(camGoal) < 0.004) { camera.position.copy(camGoal); camGoal = null; }
  }
  controls.update();
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
});

/* ---------------- UI ---------------- */
document.getElementById('bar').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-ex]');
  if (!b) return;
  exId = b.dataset.ex;
  for (const x of document.querySelectorAll('#bar button')) x.classList.toggle('on', x.dataset.ex === exId);
  document.getElementById('exname').textContent = EX[exId].name;
  document.getElementById('exmeta').textContent = EX[exId].meta;
  t = 0;
  poseAt(exId, 0);
  updateBand(exId);
});
document.getElementById('views').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-view]');
  if (b) setView(b.dataset.view);
});
document.getElementById('models').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-model]');
  if (b) loadModel(b.dataset.model);
});

setView('quarter');
loadModel('sampleA');
animate();

// 调试钩子
window.__t = (v) => { t = v; poseAt(exId, v); updateBand(exId); };
window.__view = (n) => setView(n);
window.__pause = () => { playing = false; };
window.__ex = (id) => { exId = id; t = 0.5; poseAt(id, 0.5); updateBand(id); };
window.__dbg = () => ({ vrm: !!vrm, bones: vrm ? countBones(vrm.scene) : 0 });