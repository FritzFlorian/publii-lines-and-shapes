# Dev container: pnpm tooling, Publii's renderer and Playwright for previews and tests.
# Publii is baked as a SIBLING of the workspace (/workspace/Publii), where
# scripts/paths.ts expects it.
FROM node:26.13.1-trixie@sha256:f8e5d4bb28fa55c74f1345166a082a10b7c68f22304350c1ce0d18358ae94996

# pnpm via the image's npm (Node ≥ 25 no longer ships corepack), at the version
# pinned in package.json's packageManager; installed globally for all users.
RUN npm install -g pnpm@11.28.9

# Runtime shared library for Publii's keytar module. keytar sits in the renderer's
# require chain so it must load (dlopen libsecret-1.so.0), but preview rendering
# never actually calls it — so the library just needs to be present.
# unzip: used by scripts/fetch-plugins.ts to unpack the marketplace plugins.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libsecret-1-0 unzip \
  && rm -rf /var/lib/apt/lists/*

# --- Publii (baked, real install — this path is NOT bind-mounted) -------------------
COPY publii.version.json /tmp/pin/
COPY scripts/fetch-plugins.ts /tmp/pin/scripts/
RUN git clone --depth 1 \
      --branch "$(node -p 'require("/tmp/pin/publii.version.json").publii.sourceRef')" \
      "$(node -p 'require("/tmp/pin/publii.version.json").publii.sourceRepo')" \
      /workspace/Publii
# The renderer's runtime deps live in app/package.json, separate from the root
# Electron build tooling, which the preview never uses; so install only there.
# Same flags as scripts/host/setup.ts, which explains them; uses the image's bundled
# npm (≥ 11.10 for --min-release-age).
WORKDIR /workspace/Publii/app
RUN npm install --no-save --ignore-scripts --min-release-age=14 --no-audit --no-fund \
  && npm rebuild better-sqlite3 keytar
RUN node /tmp/pin/scripts/fetch-plugins.ts /workspace/Publii/plugins \
  && rm -rf /tmp/pin
# The preview writes the site copy and render output into /workspace/Publii/sites,
# also when it runs as `node` (devcontainer.json's default remoteUser). Only that
# folder is handed over, a full own of the folder solws down building the image.
RUN mkdir -p /workspace/Publii/sites && chown node:node /workspace/Publii/sites

# --- Playwright system libraries + browser (baked) ---------------------------------
# install-deps needs root (we are root at build time) and installs apt packages system-wide.
# Pin PLAYWRIGHT_BROWSERS_PATH to a stable, all-users path so the browser baked here is
# found at test time regardless of the runtime user's home (or an IDE-injected default).
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# The workspace's pinned devDependencies (temporary) so Playwright picks the matching
# system packages and browser. The real workspace is bind-mounted over
# /workspace/mytheme at runtime, so none of this is used after the build.
WORKDIR /workspace/mytheme
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile \
  && pnpm exec playwright install-deps chromium \
  && pnpm exec playwright install chromium \
  && rm -rf node_modules package.json pnpm-lock.yaml pnpm-workspace.yaml
# No USER here: devcontainer.json picks the runtime user (see its remoteUser).
