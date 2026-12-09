// Give the freshly built shortcut its Chinese name.
// PowerShell only writes ASCII names reliably (see tools/make-shortcut.ps1),
// so the rename happens here instead.
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const desktop = join(process.env.USERPROFILE, 'Desktop');
const from = join(desktop, 'DeskBuddy.lnk');
const to = join(desktop, '久坐搭子.lnk');

if (!existsSync(from)) {
  console.error('shortcut missing:', from);
  process.exit(1);
}
if (existsSync(to)) rmSync(to, { force: true });
renameSync(from, to);
console.log('shortcut ->', to);