// 一次性迁移：把旧 state.swaps 转成 v2 的 customPlan（仅保留今天的覆盖），然后删掉 swaps 字段。
// 用法：node tools/migrate-plan.mjs
// 安全：先备份再改；如果 state 已经是 v2+ 则跳过。
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STATE = join(ROOT, 'data', 'state.json');
const BACKUP = join(ROOT, 'data', 'backup');

if (!existsSync(STATE)) {
  console.log('no state.json, nothing to migrate');
  process.exit(0);
}

const raw = JSON.parse(readFileSync(STATE, 'utf8'));

if ((raw.version || 1) >= 2 && !raw.swaps) {
  console.log(`state already v${raw.version || 2}, no swaps field — skip`);
  process.exit(0);
}

// 备份
const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const bak = join(BACKUP, `state-pre-v2-migration-${ts}.json`);
copyFileSync(STATE, bak);
console.log(`backed up → ${bak}`);

// 迁移 swaps → customPlan（仅今天）
const today = (() => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
})();

const customPlan = {};
if (raw.swaps && raw.swaps[today]) {
  customPlan[today] = {};
  for (const [slot, actionId] of Object.entries(raw.swaps[today])) {
    if (actionId) customPlan[today][slot] = actionId;
  }
  if (Object.keys(customPlan[today]).length === 0) delete customPlan[today];
}

const next = {
  ...raw,
  version: 2,
  weeklyPlan: raw.weeklyPlan ?? null,
  customPlan,
};
delete next.swaps;

writeFileSync(STATE, JSON.stringify(next, null, 2), 'utf8');
console.log(`migrated: version=${next.version}, customPlan keys=${Object.keys(customPlan).length}, swaps removed`);
