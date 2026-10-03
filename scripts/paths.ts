// Repo and Publii paths for the dev tooling, and where each part runs:
//   dev container: preview and tests, with Publii (code and data dir in one) baked
//                  into the image next to the workspace.
//   host:          content authoring in the Publii app, built from its own checkout.
import os from "node:os";
import path from "node:path";
import { fail, tryExec } from "./cli.ts";

export const REPO_ROOT = path.resolve(import.meta.dirname, "..");

export const SITE_NAME = "lines-and-shapes".toLowerCase();
export const THEME_NAME = "lines-and-shapes".toLowerCase(); // Publii expects this lower case!

// Repo-side sources, copied into Publii (see site-sync.ts).
export const THEME_SOURCE_DIR = path.join(REPO_ROOT, "theme");
export const FIXTURE_INPUT_DIR = path.join(
  REPO_ROOT,
  "fixtures",
  SITE_NAME,
  "input",
);

export const REFERENCE_DIR = path.join(REPO_ROOT, "reference");
export const PORT = 4321;

export function siteInputDir(publiiDataDir: string): string {
  return path.join(publiiDataDir, "sites", SITE_NAME, "input");
}

// ---- dev container ----------------------------------------------------------

// Set in .devcontainer/devcontainer.json.
const IN_DEVCONTAINER = Boolean(process.env.LINES_AND_SHAPES_DEVCONTAINER);

export const CONTAINER_PUBLII_DIR = path.resolve(REPO_ROOT, "..", "Publii");

export function requireContainer(command: string): void {
  if (!IN_DEVCONTAINER) fail(`\`${command}\` runs in the dev container.`);
}

// ---- host -------------------------------------------------------------------

export const HOST_PUBLII_DIR = path.join(REPO_ROOT, ".publii-host", "Publii");

export function requireHost(command: string): void {
  if (IN_DEVCONTAINER) {
    fail(`\`${command}\` runs on the host, not in the dev container.`);
  }
}

// Publii's data dir is always <Documents>/Publii (Publii's app.js), where
// Documents may be localized.
export function hostPubliiDataDir(): string {
  const documentsDir =
    tryExec("xdg-user-dir", ["DOCUMENTS"]) ||
    path.join(os.homedir(), "Documents");
  return path.join(documentsDir, "Publii");
}
