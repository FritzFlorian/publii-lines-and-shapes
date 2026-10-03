// Copies between the repo and a Publii site. Each artifact flows one way at a time:
//   theme/            → <site input>/themes/<theme> (and the app's themes/<theme>)
//   fixture input dir ↔ <site input>, on request (preview, host:save/load)
// Real copies, never links: Publii writes into these dirs (e.g. the generated
// style.css in the theme dir), and those writes must not land in the repo.
import fs from "node:fs";
import path from "node:path";
import { THEME_SOURCE_DIR } from "./paths.ts";

export type InputDiff = {
  added: string[];
  changed: string[];
  removed: string[];
};

const SITE_INPUT_DIRS = [
  "config/plugins",
  "root-files",
  "media/temp",
  "media/website",
  "media/posts",
  "media/files",
  "media/tags",
  "media/authors",
  "media/plugins",
  "themes",
  "languages",
];

// Not site content: the site's theme copy (always copied from theme/), Publii's
// upload staging dir, and the side files of an open SQLite DB.
function isExcluded(rel: string): boolean {
  const p = rel.split(path.sep).join("/");
  return (
    p === "themes" ||
    p.startsWith("themes/") ||
    p === "media/temp" ||
    p.startsWith("media/temp/") ||
    /\.sqlite-(journal|wal|shm)$/.test(p)
  );
}

// Relative paths of all files under root (none if it doesn't exist).
function listFiles(root: string, rel = ""): string[] {
  const dir = path.join(root, rel);
  if (!fs.existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = path.join(rel, entry.name);
    if (isExcluded(child)) continue;
    if (entry.isDirectory()) files.push(...listFiles(root, child));
    else files.push(child);
  }
  return files;
}

function sameContent(a: string, b: string): boolean {
  return (
    fs.statSync(a).size === fs.statSync(b).size &&
    fs.readFileSync(a).equals(fs.readFileSync(b))
  );
}

export function copyTheme(dest: string): void {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(THEME_SOURCE_DIR, dest, { recursive: true });
}

// What mirrorInput(src, dest) would do to dest.
export function diffInput(src: string, dest: string): InputDiff {
  const srcFiles = listFiles(src);
  const destFiles = new Set(listFiles(dest));
  const diff: InputDiff = { added: [], changed: [], removed: [] };
  for (const rel of srcFiles) {
    if (!destFiles.has(rel)) diff.added.push(rel);
    else if (!sameContent(path.join(src, rel), path.join(dest, rel)))
      diff.changed.push(rel);
    destFiles.delete(rel);
  }
  diff.removed = [...destFiles];
  return diff;
}

// Makes dest's site content equal to src's (excluded paths are left alone).
export function mirrorInput(
  src: string,
  dest: string,
  diff: InputDiff = diffInput(src, dest),
): void {
  for (const rel of [...diff.added, ...diff.changed]) {
    fs.mkdirSync(path.dirname(path.join(dest, rel)), { recursive: true });
    fs.copyFileSync(path.join(src, rel), path.join(dest, rel));
  }
  for (const rel of diff.removed) fs.rmSync(path.join(dest, rel));
  // The dirs Publii creates for every site (app/back-end/site.js); the renderer
  // expects them, and git can't carry the empty ones in the fixture.
  for (const dir of SITE_INPUT_DIRS) {
    fs.mkdirSync(path.join(dest, dir), { recursive: true });
  }
}
