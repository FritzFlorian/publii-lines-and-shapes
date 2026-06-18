// Fast-iteration preview script for MyTheme.
// Forks Publii's renderer worker directly, skipping the Electron UI.
// One-shot: `node dev.ts` renders once; open preview/index.html yourself.
// Watch:    `node dev.ts --watch` renders, serves, and live-reloads on save.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";

// Configure dirs, may be made dynamic later on.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLII_DIR = path.resolve(__dirname, "..", "Publii");
const SITES_DIR = path.join(PUBLII_DIR, "sites");
const SITE_NAME = "lines-and-shapes".toLowerCase();
const THEME_NAME = "lines-and-shapes".toLowerCase(); // Publii expects this to be lower case!

const siteDir = path.join(SITES_DIR, SITE_NAME);
const siteThemeLink = path.join(siteDir, "input", "themes", THEME_NAME);
const appThemeLink = path.join(PUBLII_DIR, "themes", THEME_NAME);
const themeSource = path.join(__dirname, "theme");
const siteConfigDir = path.join(siteDir, "input", "config");
const siteConfigPath = path.join(siteConfigDir, "site.config.json");
const workerPath = path.join(
  PUBLII_DIR,
  "app",
  "back-end",
  "workers",
  "renderer",
  "preview.js",
);
const previewDir = path.join(siteDir, "preview");
const previewRoot = path.resolve(previewDir);

const PORT = 4321;
const HOSTS = new Set<string>([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ORIGINS = new Set<string>([
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${PORT}`,
]);

// ---- build preview ------------------------------------------------------------

type WorkerMessage = {
  type?: string;
  result?: true | string;
  progress?: number;
  message?: string;
};

function copyThemeTo(target: string): void {
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(themeSource, target, { recursive: true });
}

function renderOnce(): Promise<void> {
  return new Promise((resolve, reject) => {
    copyThemeTo(siteThemeLink);
    copyThemeTo(appThemeLink);

    const siteConfig = JSON.parse(fs.readFileSync(siteConfigPath, "utf8"));
    if (siteConfig.theme !== THEME_NAME) {
      return reject(
        new Error(
          `The WebSite uses ${siteConfig.theme}, to run the quick preview select ${THEME_NAME} as theme.`,
        ),
      );
    }

    const child = fork(workerPath, [], {
      stdio: ["inherit", "inherit", "inherit", "ipc"],
    });
    let settled = false;

    child.send({
      type: "dependencies",
      appDir: PUBLII_DIR,
      sitesDir: SITES_DIR,
      siteConfig,
      itemID: false,
      postData: false,
      previewMode: true,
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
          reject(new Error("render failed: " + msg.result));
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
  if (origin && !ORIGINS.has(origin)) {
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
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }

  let resolved = path.resolve(previewRoot, "." + decoded);
  if (
    resolved !== previewRoot &&
    !resolved.startsWith(previewRoot + path.sep)
  ) {
    res.writeHead(403).end();
    return;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch {
    res.writeHead(404).end();
    return;
  }

  if (stat.isDirectory()) {
    const indexPath = path.join(resolved, "index.html");
    try {
      stat = fs.statSync(indexPath);
    } catch {
      res.writeHead(404).end();
      return;
    }
    resolved = indexPath;
  }

  // Re-check containment after symlink resolution, so a symlink pointing
  // outside previewRoot can't be used to escape.
  let real: string;
  try {
    real = fs.realpathSync(resolved);
  } catch {
    res.writeHead(404).end();
    return;
  }
  if (real !== previewRoot && !real.startsWith(previewRoot + path.sep)) {
    res.writeHead(403).end();
    return;
  }

  const ext = path.extname(real).toLowerCase();
  const mime = MIME[ext] ?? "application/octet-stream";

  if (ext === ".html") {
    let html = fs.readFileSync(real, "utf8");
    // Publii bakes absolute file:// URLs into preview output (see
    // renderer.js:553 — domain is forced to 'file:///' + outputDir in
    // preview mode, regardless of the relativeUrls flag). Strip that
    // prefix so links resolve against our HTTP server instead.
    html = html.replaceAll("file://" + previewRoot, "");
    html = html.includes("</body>")
      ? html.replace("</body>", RELOAD_SNIPPET + "</body>")
      : html + RELOAD_SNIPPET;
    const buf = Buffer.from(html);
    res.writeHead(200, { "Content-Type": mime, "Content-Length": buf.length });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    res.end(buf);
    return;
  }

  res.writeHead(200, { "Content-Type": mime, "Content-Length": stat.size });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(real).pipe(res);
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

  fs.watch(themeSource, { recursive: true }, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(trigger, 200);
  });

  fs.watch(siteConfigDir, { recursive: false }, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(trigger, 200);
  });
}

// ---- entry -----------------------------------------------------------------

const watch = process.argv.includes("--watch");

try {
  await renderOnce();
  if (watch) {
    await startServer();
    const url = `http://127.0.0.1:${PORT}/`;
    console.log(`live preview: ${url}`);
    startWatcher();
  } else {
    console.log("preview: file://" + path.join(previewDir, "index.html"));
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
