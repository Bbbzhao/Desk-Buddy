// 下载 3D 试水用的角色模型（CC0 / 开源）
// 用法：node tools/fetch-models.mjs
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'models');

const Q = 'https://cdn.jsdelivr.net/gh/trebeljahr/quaternius-showcase@main/public/glb';
const T = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf';

const FILES = {
  'men-casual.glb': `${Q}/modular_men/Casual.glb`,
  'men-casual2.glb': `${Q}/modular_men/Casual2.glb`,
  'women-casual.glb': `${Q}/modular_women/Casual.glb`,
  'men-suit.glb': `${Q}/modular_men/Suit.glb`,
  'modular_men-Worker.glb': `${Q}/modular_men/Worker.glb`,
  'modular_women-Worker.glb': `${Q}/modular_women/Worker.glb`,
  'men-adventurer.glb': `${Q}/modular_men/Adventurer.glb`,
  'men-beach.glb': `${Q}/modular_men/Beach.glb`,
  'men-farmer.glb': `${Q}/modular_men/Farmer.glb`,
  'platformer-character.glb': `${Q}/platformer_game_pack/Character.glb`,
  'platformer-humanoid.glb': `${Q}/platformer_game_pack/Character_HumanoidRig.glb`,
  'Xbot.glb': `${T}/Xbot.glb`,
  'Soldier.glb': `${T}/Soldier.glb`,
};

await mkdir(OUT, { recursive: true });
for (const [name, url] of Object.entries(FILES)) {
  const dest = join(OUT, name);
  try {
    const s = await stat(dest);
    if (s.size > 1024) { console.log(`skip ${name} (${Math.round(s.size / 1024)}KB)`); continue; }
  } catch {}
  const res = await fetch(url);
  if (!res.ok) { console.log(`FAIL ${name} ${res.status}`); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buf);
  console.log(`ok   ${name} ${Math.round(buf.length / 1024)}KB`);
}