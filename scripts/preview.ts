// Preview loop: forks Publii's renderer worker directly, skipping the Electron UI.
// `node scripts/preview.ts` renders once; `--watch` also serves and live-reloads on save.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fork } from "node:child_process";
import {
  CONTAINER_PUBLII_DIR as PUBLII_DIR,
  FIXTURE_INPUT_DIR,
  PORT,
  THEME_NAME,
  THEME_SOURCE_DIR,
  requireContainer,
  siteInputDir,
} from "./paths.ts";
import { copyTheme, mirrorInput } from "./site-sync.ts";

requireContainer("pnpm preview");

const sitesDir = path.join(PUBLII_DIR, "sites");
const inputDir = siteInputDir(PUBLII_DIR);
const siteThemeDir = path.join(inputDir, "themes", THEME_NAME);
const siteConfigPath = path.join(inputDir, "config", "site.config.json");
const workerPath = path.join(
  PUBLII_DIR,
  "app",
  "back-end",
  "workers",
  "renderer",
  "preview.js",
);
// Rendered as for deployment (previewMode: false), so the output is what gets published.
const outputDir = path.join(path.dirname(inputDir), "output");
const outputRoot = path.resolve(outputDir);
// The site's domain from its settings, read on each render; the server strips it.
let siteDomain = "";

const HOSTS = new Set<string>([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

// ---- build preview ------------------------------------------------------------

type WorkerMessage = {
  type?: string;
  result?: true | string | { message: string; desc?: string }[];
  progress?: number;
  message?: string;
};

function renderOnce(): Promise<void> {
  return new Promise((resolve, reject) => {
    mirrorInput(FIXTURE_INPUT_DIR, inputDir);
    copyTheme(siteThemeDir);
    const siteConfig = JSON.parse(fs.readFileSync(siteConfigPath, "utf8"));
    if (siteConfig.theme !== THEME_NAME) {
      return reject(
        new Error(
          `The WebSite uses ${siteConfig.theme}, to run the quick preview select ${THEME_NAME} as theme.`,
        ),
      );
    }
    siteDomain = siteConfig.domain;

    const child = fork(workerPath, [], {
      cwd: PUBLII_DIR,
      stdio: ["inherit", "inherit", "inherit", "ipc"],
    });
    let settled = false;

    child.send({
      type: "dependencies",
      appDir: PUBLII_DIR,
      sitesDir,
      siteConfig,
      itemID: false,
      postData: false,
      previewMode: false,
      mode: "full",
      previewLocation: "",
    });

    child.on("message", (raw: unknown) => {
      const msg = raw as WorkerMessage;
      if (msg.type === "app-rendering-results") {
        settled = true;
        if (msg.result === true) {
          console.log("\nrender OK");
          resolve();
        } else {
          const detail = Array.isArray(msg.result)
            ? msg.result.map((e) => e.desc || e.message).join("\n")
            : msg.result;
          reject(new Error("render failed: " + detail));
        }
      } else if (msg.progress !== undefined || msg.message) {
        console.log(`[${msg.progress ?? "--"}%] ${msg.message ?? msg.type}`);
      }
    });

    child.on("exit", (code) => {
      if (!settled) reject(new Error(`worker exited with code ${code}`));
    });
  });
}

// ---- watch mode ------------------------------------------------------------

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const RELOAD_SNIPPET = `\n<script>new EventSource('/__reload__').addEventListener('message',()=>location.reload());</script>\n`;

const sseClients = new Set<http.ServerResponse>();

function broadcastReload(): void {
  console.log(`Broadcast Reload to ${sseClients.size} clients.`);
  for (const res of sseClients) res.write("data: reload\n\n");
}

function handleSSE(req: http.IncomingMessage, res: http.ServerResponse): void {
  const origin = req.headers.origin;
  // Same-origin EventSource may omit Origin; only reject if set and foreign.
  if (origin && origin !== `http://${req.headers.host}`) {
    res.writeHead(403).end();
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(": connected\n\n");
  sseClients.add(res);
  req.on("close", () => sseClients.delete(res));
}

function serveStatic(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
): void {
  let file: string;
  try {
    file = path.resolve(outputRoot, "." + decodeURIComponent(pathname));
    if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    // Resolve symlinks before the containment check, so none can escape outputRoot.
    file = fs.realpathSync(file);
  } catch {
    res.writeHead(404).end();
    return;
  }
  if (file !== outputRoot && !file.startsWith(outputRoot + path.sep)) {
    res.writeHead(403).end();
    return;
  }

  const ext = path.extname(file).toLowerCase();
  let body = fs.readFileSync(file);
  if (ext === ".html") {
    // Publii bakes the site's domain into absolute URLs; strip it so links
    // resolve against this server. The bare domain (the home link) becomes "/".
    let html = body.toString("utf8");
    if (siteDomain) {
      html = html.replaceAll(siteDomain + "/", "/").replaceAll(siteDomain, "/");
    }
    html = html.includes("</body>")
      ? html.replace("</body>", RELOAD_SNIPPET + "</body>")
      : html + RELOAD_SNIPPET;
    body = Buffer.from(html);
  }
  res.writeHead(200, {
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    "Content-Length": body.length,
  });
  res.end(req.method === "HEAD" ? undefined : body);
}

function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): void {
  if (!req.headers.host || !HOSTS.has(req.headers.host)) {
    res.writeHead(403).end();
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405).end();
    return;
  }

  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (url.pathname === "/__reload__") {
    handleSSE(req, res);
  } else {
    serveStatic(req, res, url.pathname);
  }
}

function startServer(): Promise<http.Server> {
  return new Promise((resolve) => {
    const server = http.createServer(handleRequest);
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

function startWatcher(): void {
  let timer: NodeJS.Timeout | null = null;
  let rendering = false;
  let pending = false;

  async function trigger(): Promise<void> {
    if (rendering) {
      pending = true;
      return;
    }
    rendering = true;
    try {
      await renderOnce();
      broadcastReload();
    } catch (e) {
      console.error((e as Error).message);
    } finally {
      rendering = false;
      if (pending) {
        pending = false;
        trigger();
      }
    }
  }

  function schedule(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(trigger, 200);
  }

  // Theme sources and the fixture's site settings.
  fs.watch(THEME_SOURCE_DIR, { recursive: true }, schedule);
  fs.watch(path.join(FIXTURE_INPUT_DIR, "config"), schedule);
}

// ---- entry -----------------------------------------------------------------

try {
  await renderOnce();
  if (process.argv.includes("--watch")) {
    await startServer();
    console.log(`live preview: http://127.0.0.1:${PORT}/`);
    startWatcher();
  } else {
    console.log("output: " + outputDir);
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
