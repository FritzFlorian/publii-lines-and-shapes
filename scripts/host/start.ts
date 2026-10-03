// `pnpm host:start`: copies theme/ into the Publii app (its themes/<theme> and the
// site's own copy, which is what Publii renders), then starts the app.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  HOST_PUBLII_DIR,
  THEME_NAME,
  THEME_SOURCE_DIR,
  hostPubliiDataDir,
  requireHost,
  siteInputDir,
} from "../paths.ts";
import { copyTheme } from "../site-sync.ts";

requireHost("pnpm host:start");

const dataDir = hostPubliiDataDir();
const themeDirs = [path.join(dataDir, "themes", THEME_NAME)];
if (fs.existsSync(siteInputDir(dataDir))) {
  themeDirs.push(path.join(siteInputDir(dataDir), "themes", THEME_NAME));
}
// Before the first start (license not yet accepted) the data dir doesn't exist;
// leave its creation to Publii.
if (fs.existsSync(path.join(dataDir, "config", "app-config.json"))) {
  for (const dir of themeDirs) {
    copyTheme(dir);
    console.log(`copied ${THEME_SOURCE_DIR} → ${dir}`);
  }
}

const { status } = spawnSync("npm", ["start", "--", "--no-sandbox"], {
  cwd: HOST_PUBLII_DIR,
  stdio: "inherit",
});
process.exitCode = status ?? 1;
