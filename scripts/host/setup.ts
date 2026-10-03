// `pnpm host:setup`: prepares content authoring in the Publii desktop app on a Linux
// host. Publii runs from its own source checkout (the official Linux packages are
// x86-64 only). The fixture is copied into the app once; afterwards content moves
// only via `pnpm host:save` / `pnpm host:load`. Idempotent; asks before building.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import pins from "../../publii.version.json" with { type: "json" };
import { confirm, fail, gitClone, tryExec } from "../cli.ts";
import { fetchPlugins } from "../fetch-plugins.ts";
import {
  FIXTURE_INPUT_DIR,
  HOST_PUBLII_DIR,
  REPO_ROOT,
  SITE_NAME,
  hostPubliiDataDir,
  requireHost,
  siteInputDir,
} from "../paths.ts";
import { mirrorInput } from "../site-sync.ts";

// npm is pinned as a devDependency because pnpm's Node runtime ships without npm, so
// a bare `npm` would otherwise be whatever the machine has on PATH. The pin must be
// at least 11.10 for `--min-release-age`. Under `pnpm host:setup`, the repo's
// node_modules/.bin comes first on PATH, so `npm` is the pinned one; its
// package.json gives the pinned version, to check that before building.
const PINNED_NPM_PACKAGE = path.join(
  REPO_ROOT,
  "node_modules",
  "npm",
  "package.json",
);

// Records the built release and steps; outside the clone so its `git status` stays clean.
const BUILT_MARKER = path.join(path.dirname(HOST_PUBLII_DIR), "built");

// Publii's documented build steps, as [dir relative to the checkout, npm args].
// `install --no-save` follows the lockfiles without rewriting them (`npm ci` would
// reject them: app/package-lock.json lacks ssh2's optional cpu-features). Install
// scripts are skipped, then run only for the packages that need them (`rebuild`):
// electron downloads its binary, better-sqlite3 and keytar are native modules.
// --min-release-age only affects versions npm resolves itself (the lockfile gaps).
const INSTALL = [
  "install",
  "--no-save",
  "--ignore-scripts",
  "--min-release-age=14",
  "--no-audit",
  "--no-fund",
];
const BUILD_STEPS: [string, string[]][] = [
  [".", INSTALL],
  [".", ["rebuild", "electron"]],
  ["app", INSTALL],
  ["app", ["rebuild", "better-sqlite3", "keytar"]],
  [".", ["run", "prepare-editor"]],
  [".", ["run", "prod"]],
];

function tryRead(file: string): string | undefined {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

// 1. Host gate.
requireHost("pnpm host:setup");
if (process.platform !== "linux") {
  fail("host:setup supports Linux only.");
}
const appDir = hostPubliiDataDir();

// 2. Publii source at the pinned release; re-cloned if missing or stale (which
// also drops any previous build).
const { sourceRepo, sourceRef } = pins.publii;
const cloned = tryExec("git", [
  "-C",
  HOST_PUBLII_DIR,
  "describe",
  "--tags",
  "--exact-match",
]);
if (cloned !== sourceRef) {
  console.log(
    `${HOST_PUBLII_DIR} is ${cloned ?? "missing"}; cloning ${sourceRef} …`,
  );
  fs.rmSync(BUILT_MARKER, { force: true });
  gitClone(sourceRepo, HOST_PUBLII_DIR, sourceRef);
}

// 3. Build it to run. Opt-in, since it installs Electron and native modules on this
// machine. The marker records the release and the steps, so changing either rebuilds.
const buildId = `${sourceRef} ${JSON.stringify(BUILD_STEPS)}`;
if (tryRead(BUILT_MARKER) !== buildId) {
  const pinnedNpm = JSON.parse(tryRead(PINNED_NPM_PACKAGE) ?? "{}").version;
  const pathNpm = tryExec("npm", ["--version"]);
  if (!pinnedNpm || pathNpm !== pinnedNpm) {
    fail(
      `\`npm\` is ${pathNpm ?? "missing"}, not the pinned ${pinnedNpm ?? "devDependency"}. ` +
        "Run `pnpm install`, then start this with `pnpm host:setup`.",
    );
  }
  const steps = BUILD_STEPS.map(
    ([dir, args]) => `  (in ${dir}) npm@${pinnedNpm} ${args.join(" ")}`,
  );
  console.log(
    `\nTo run Publii ${sourceRef}, this will run in ${HOST_PUBLII_DIR}:\n` +
      steps.join("\n") +
      "\nIt downloads Electron and Publii's dependencies (several hundred MB) " +
      "and compiles native modules.",
  );
  if (!(await confirm("Proceed? [y/N] "))) {
    fail("Aborted; nothing was installed.");
  }
  for (const [dir, args] of BUILD_STEPS) {
    execFileSync("npm", args, {
      cwd: path.join(HOST_PUBLII_DIR, dir),
      stdio: "inherit",
    });
  }
  fs.writeFileSync(BUILT_MARKER, buildId);
}
console.log(`Publii ${sourceRef} built in ${HOST_PUBLII_DIR}`);

// 4. App initialized (first run creates the app dir after accepting the license).
if (!fs.existsSync(path.join(appDir, "config", "app-config.json"))) {
  fail(
    `Publii has not been initialized at ${appDir} yet. Start it with \`pnpm host:start\`, ` +
      "accept the license, close it, then re-run `pnpm host:setup`.",
  );
}

// 5. Site content: a copy of the fixture, made once. A symlink is left over from the
// earlier symlink setup and points into the repo, so replacing it loses nothing.
const appInputDir = siteInputDir(appDir);
if (fs.lstatSync(appInputDir, { throwIfNoEntry: false })?.isSymbolicLink()) {
  fs.unlinkSync(appInputDir);
}
if (!fs.existsSync(appInputDir)) {
  mirrorInput(FIXTURE_INPUT_DIR, appInputDir);
  console.log(`copied ${FIXTURE_INPUT_DIR} → ${appInputDir}`);
} else {
  console.log(
    `${appInputDir} exists; sync it with \`pnpm host:save\` / \`pnpm host:load\`.`,
  );
}

// 6. Plugins.
await fetchPlugins(path.join(appDir, "plugins"));

console.log(
  `\nDone. Start Publii with \`pnpm host:start\` and select the "${SITE_NAME}" site; ` +
    "save your edits back into the repo with `pnpm host:save`.",
);
