// Installs the marketplace plugins pinned in publii.version.json (e.g.
// coreLightboxGallery) into a Publii plugins dir. They are not part of Publii's
// source, and the renderer loads them from <pluginsDir>/<name>/main.js.
// Used at dev-container image build (CLI) and by host/setup.ts (import).
// Only Node built-ins plus the `unzip` binary: runs before any pnpm install.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import pins from "../publii.version.json" with { type: "json" };

function installedVersion(pluginDir: string): string | undefined {
  try {
    const manifest = fs.readFileSync(
      path.join(pluginDir, "plugin.json"),
      "utf8",
    );
    return JSON.parse(manifest).version;
  } catch {
    return undefined;
  }
}

export async function fetchPlugins(pluginsDir: string): Promise<void> {
  fs.mkdirSync(pluginsDir, { recursive: true });

  for (const plugin of pins.plugins) {
    const target = path.join(pluginsDir, plugin.name);
    if (installedVersion(target) === plugin.version) {
      console.log(`plugin ${plugin.name} ${plugin.version}: already installed`);
      continue;
    }

    const res = await fetch(plugin.url);
    if (!res.ok) {
      throw new Error(`Downloading ${plugin.url} failed: HTTP ${res.status}`);
    }

    // Extract next to the target so the final rename stays on one filesystem.
    const tmp = fs.mkdtempSync(path.join(pluginsDir, ".fetch-"));
    try {
      const zip = path.join(tmp, "plugin.zip");
      fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
      execFileSync("unzip", ["-q", zip, "-d", tmp], { stdio: "inherit" });

      const extracted = path.join(tmp, plugin.name);
      if (installedVersion(extracted) !== plugin.version) {
        throw new Error(
          `${plugin.url} did not contain ${plugin.name}/plugin.json at version ${plugin.version}`,
        );
      }
      fs.rmSync(target, { recursive: true, force: true });
      fs.renameSync(extracted, target);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    console.log(
      `plugin ${plugin.name} ${plugin.version}: installed to ${target}`,
    );
  }
}

if (import.meta.main) {
  const pluginsDir = process.argv[2];
  if (!pluginsDir)
    throw new Error("usage: node scripts/fetch-plugins.ts <pluginsDir>");
  await fetchPlugins(pluginsDir);
}
