// Writes a Windows .lnk by hand, without COM.
//
// Not needed to ship the app (tools/make-shortcut.ps1 uses WScript.Shell), but
// kept because it made the icon bug diagnosable: when a shortcut shows the
// white-page placeholder you can rewrite only the header field you suspect and
// re-check, which WScript.Shell does not allow.
//
// Two things were wrong at first and are fixed here; both are easy to repeat:
//   1. The three FILETIME fields in the header are 8 bytes each. Writing 4
//      shifted every later field, so the shell read a garbage HotKey.
//   2. StringData counts characters *including* the terminating NUL, and the
//      NUL must be written. Otherwise the shell ignores every string after the
//      broken one - including ICON_LOCATION, which then silently falls back.
//
// Also: the ICON_LOCATION string holds a path only; the icon index lives in the
// header (IconIndex). Passing "app.ico,0" makes the shell look for a file whose
// name really ends in ",0" and the shortcut goes blank.
//
// Usage:  node tools/make-lnk.mjs <out.lnk> <target.exe> [args...]
//   env ICON=<path to .ico>  WORKDIR=<dir>  SHOW=1|3|7  NAME=<description>
//   env IDLIST_HEX=<hex pidl from tools/pidl.ps1>  (adds a target IDList)
// Exits non-zero on bad input.

import { writeFileSync } from 'node:fs';
import { dirname, basename, isAbsolute } from 'node:path';

const [, , outArg, targetArg, ...args] = process.argv;
if (!outArg || !targetArg) {
  console.error('usage: node tools/make-lnk.mjs <out.lnk> <target> [args...]');
  process.exit(2);
}

const out = outArg;
const target = targetArg;
const icon = process.env.ICON || '';
const workdir = process.env.WORKDIR || dirname(target);
const show = Number(process.env.SHOW || 1);
const name = process.env.NAME || '';

if (!isAbsolute(target)) {
  console.error('target must be an absolute path:', target);
  process.exit(2);
}

const u16 = (n) => {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n >>> 0);
  return b;
};
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
};
const utf16 = (s) => Buffer.from(s, 'utf16le');
const ansi = (s) => Buffer.from(s + '\0', 'latin1');

// ---- ShellLinkHeader ------------------------------------------------------
const HEADER_SIZE = 0x4c;
const idListHex = (process.env.IDLIST_HEX || '').replace(/\s+/g, '');
const idList = idListHex ? Buffer.from(idListHex, 'hex') : Buffer.alloc(0);

const flags =
  (idList.length ? 0x00000001 : 0) | // HasLinkTargetIDList
  0x00000002 | // HasLinkInfo
  (name ? 0x00000004 : 0) | // HasName
  0x00000008 | // HasRelativePath
  0x00000010 | // HasWorkingDir
  (args.length ? 0x00000020 : 0) | // HasArguments
  (icon ? 0x00000040 : 0) | // HasIconLocation
  0x00000080; // IsUnicode

const header = Buffer.concat([
  u32(HEADER_SIZE),
  Buffer.from([0x01, 0x14, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46]), // CLSID_ShellLink
  u32(flags),
  u32(0x00000020), // FILE_ATTRIBUTE_ARCHIVE
  u32(0), u32(0), // creation time (FILETIME, 8 bytes)
  u32(0), u32(0), // access time
  u32(0), u32(0), // write time
  u32(0), // file size
  u32(0), // icon index
  u32(show),
  u16(0), // hotkey
  u16(0), // reserved
  u32(0), // reserved
  u32(0), // reserved
]);

// ---- LinkInfo (VolumeID + absolute local base path) -----------------------
const volumeId = Buffer.concat([
  u32(0), // patched below: VolumeIDSize
  u32(3), // DRIVE_FIXED
  u32(0), // drive serial
  u32(0x10), // offset to volume label (empty)
  Buffer.from([0x00]), // volume label: empty, NUL terminated
]);

const basePathAnsi = ansi(target);
const commonSuffixAnsi = ansi('');

const LI_HEADER = 0x1c;
const volumeIdOffset = LI_HEADER;
const localBasePathOffset = volumeIdOffset + volumeId.length;
const commonPathSuffixOffset = localBasePathOffset + basePathAnsi.length;
const linkInfoSize = commonPathSuffixOffset + commonSuffixAnsi.length;

volumeId.writeUInt32LE(volumeId.length, 0);

const linkInfo = Buffer.concat([
  u32(linkInfoSize),
  u32(LI_HEADER),
  u32(1), // LinkInfoFlags: VolumeIDAndLocalBasePath
  u32(volumeIdOffset),
  u32(localBasePathOffset),
  u32(0), // CommonNetworkRelativeLinkOffset
  u32(commonPathSuffixOffset),
  volumeId,
  basePathAnsi,
  commonSuffixAnsi,
]);

// ---- StringData (fixed order: NAME, RELATIVE_PATH, WORKING_DIR, ARGS, ICON)
const strings = [];
const pushString = (s) => {
  // Count is in characters and INCLUDES the terminating NUL, which must also be
  // written; a string block without them makes the shell discard everything
  // after it (that is why ICON_LOCATION was ignored and icons came out blank).
  strings.push(Buffer.concat([u16(s.length + 1), utf16(`${s}\0`)]));
};
if (name) pushString(name);
pushString(basename(target)); // RELATIVE_PATH
pushString(workdir);
if (args.length) pushString(args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' '));
if (icon) pushString(icon); // bare path; the index belongs in the header

// ---- terminal block -------------------------------------------------------
const terminal = u32(0);

const idListBlock = idList.length
  ? Buffer.concat([u16(idList.length), idList])
  : Buffer.alloc(0);

const lnk = Buffer.concat([header, idListBlock, linkInfo, ...strings, terminal]);
writeFileSync(out, lnk);
console.log(`wrote ${out} (${lnk.length} bytes)`);
console.log(`  target ${target}`);
console.log(`  args   ${args.join(' ')}`);
console.log(`  icon   ${icon || '(none)'}`);
console.log(`  workdir ${workdir}`);
console.log(`  idlist ${idList.length ? `${idList.length} bytes` : '(none)'}`);