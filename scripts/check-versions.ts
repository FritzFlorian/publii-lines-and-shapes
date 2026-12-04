// `pnpm check:versions`: fails when a version pinned elsewhere drifts from
// package.json (Dockerfile's node and pnpm, theme/config.json's theme version).
import { readFileSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };
import theme from "../theme/config.json" with { type: "json" };

const dockerfile = readFileSync(
  new URL("../.devcontainer/Dockerfile", import.meta.url),
  "utf8",
);

const checks = [
  {
    name: "node",
    file: ".devcontainer/Dockerfile",
    expected: pkg.devEngines.runtime.version,
    actual: dockerfile.match(/^FROM node:([^-@\s]+)/m)?.[1],
  },
  {
    name: "pnpm",
    file: ".devcontainer/Dockerfile",
    expected: pkg.packageManager.replace(/^pnpm@/, ""),
    actual: dockerfile.match(/npm install -g pnpm@(\S+)/)?.[1],
  },
  {
    name: "theme",
    file: "theme/config.json",
    expected: pkg.version,
    actual: theme.version,
  },
];

const drifted = checks.filter((check) => check.actual !== check.expected);
for (const check of drifted) {
  console.error(
    `${check.name}: package.json has ${check.expected}, ${check.file} has ${check.actual ?? "no match"}`,
  );
}
process.exitCode = drifted.length > 0 ? 1 : 0;
