// `pnpm check:pins`: fails when the Dockerfile's node and pnpm versions drift from
// package.json (devEngines.runtime.version, packageManager).
import { readFileSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };

const dockerfile = readFileSync(
  new URL("../.devcontainer/Dockerfile", import.meta.url),
  "utf8",
);

const pins = [
  {
    name: "node",
    expected: pkg.devEngines.runtime.version,
    actual: dockerfile.match(/^FROM node:([^-@\s]+)/m)?.[1],
  },
  {
    name: "pnpm",
    expected: pkg.packageManager.replace(/^pnpm@/, ""),
    actual: dockerfile.match(/npm install -g pnpm@(\S+)/)?.[1],
  },
];

const drifted = pins.filter((pin) => pin.actual !== pin.expected);
for (const pin of drifted) {
  console.error(
    `${pin.name}: package.json pins ${pin.expected}, .devcontainer/Dockerfile has ${pin.actual ?? "no match"}`,
  );
}
process.exitCode = drifted.length > 0 ? 1 : 0;
