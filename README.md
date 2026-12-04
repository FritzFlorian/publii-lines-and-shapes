# Lines and Shapes

A modern [Publii](https://getpublii.com/dev/) theme that puts content on the landing page; suited to portfolios and small businesses (like an artist) rather than traditional blogs.
Only `theme/` ships; everything else supports development.
If you use this theme, see [the third party notice](./theme/ThirdParty.md) for attribution.

Live demo of the fixture site: https://fritzflorian.github.io/publii-lines-and-shapes (updated on every merge to `main`).

![Landing page of the Lines and Shapes theme on desktop](./tests/baselines/desktop/0-home-0-top.jpg)

## Translations

All theme texts default to German; change them under **Theme Settings → Further Theme Texts (Translation)**.

## Develop (dev container)

Open the repo in the dev container; rebuild it after changing `publii.version.json`.
Previews and tests render the committed site content in `fixtures/lines-and-shapes/input/`.

The container runs as the non-root `node` user. With **rootless Docker**, set `LINES_AND_SHAPES_CONTAINER_USER=root` in the environment your IDE starts from (e.g. `~/.profile`, then log in again), otherwise the container can't write to the repo; rootless Docker maps container root to your own user.

```sh
pnpm preview       # render, serve http://127.0.0.1:4321 and live-reload on save
pnpm preview:once  # render once
pnpm test          # visual regression against tests/baselines/
pnpm test:update   # re-record the baselines
pnpm typecheck
pnpm format        # or format:fix
```

## Author content (optional, Linux host)

Site content is edited in the Publii app, built from source on the host.

```sh
pnpm host:setup    # build the pinned Publii and copy the fixture in; follow its prompts
pnpm host:start    # copy theme/ into the app and start it
pnpm host:save     # app → fixture (then commit)
pnpm host:load     # fixture → app (e.g. after git pull)
```

## Release

1. Bump `version` in `theme/config.json` in a PR and merge it.
2. Run the **Release** workflow on `main` (Actions tab; repo owner only).

It tags the commit `v<version>` and attaches `lines-and-shapes-<version>.zip`, installable via Publii's theme upload. An existing version is rejected.

## Reference sources

```sh
pnpm reference     # clone the pinned Publii and the Blank theme into reference/ (read-only)
```
