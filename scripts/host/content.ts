// `pnpm host:save`: Publii app → fixture (then commit what you authored).
// `pnpm host:load`: fixture → Publii app (e.g. after `git pull`).
import fs from "node:fs";
import { confirm, fail } from "../cli.ts";
import {
  FIXTURE_INPUT_DIR,
  hostPubliiDataDir,
  requireHost,
  siteInputDir,
} from "../paths.ts";
import { diffInput, mirrorInput } from "../site-sync.ts";

requireHost("pnpm host:save/load");

const appInputDir = siteInputDir(hostPubliiDataDir());
const appInputStat = fs.lstatSync(appInputDir, { throwIfNoEntry: false });
if (!appInputStat?.isDirectory()) {
  fail(`${appInputDir} is not a site copy yet; run \`pnpm host:setup\`.`);
}

const direction = process.argv[2];
const [src, dest] =
  direction === "save"
    ? [appInputDir, FIXTURE_INPUT_DIR]
    : direction === "load"
      ? [FIXTURE_INPUT_DIR, appInputDir]
      : fail("usage: node scripts/host/content.ts save|load");

const diff = diffInput(src, dest);
if (!diff.added.length && !diff.changed.length && !diff.removed.length) {
  console.log(`${dest} is up to date with ${src}.`);
  process.exit(0);
}

console.log(
  `Copying ${src} → ${dest} would (overwriting, no conflict detection):`,
);
for (const rel of diff.added) console.log(`  add     ${rel}`);
for (const rel of diff.changed) console.log(`  change  ${rel}`);
for (const rel of diff.removed) console.log(`  remove  ${rel}`);
console.log("\nClose Publii first: it keeps the site's db.sqlite open.");
if (!(await confirm("Proceed? [y/N] "))) fail("Aborted; nothing was copied.");

mirrorInput(src, dest, diff);
console.log("Done.");
