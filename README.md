# Lines and Shapes

A modern [Publii](https://getpublii.com/dev/) theme focusing on content displayed on the landing page.
Suited better for portfolios or small business operations (like an artist), less for traditional blogs.
Only `theme/` is shipped; everything at the repo root exists to support development.
If you plan on using this theme reference [the third party notice](./ThirdParty.md) for proper attribution.

## Translations

All theme text strings (error page, aria-labels, etc.) are editable under **Theme Settings → Further Theme Texts (Translation)**.
The defaults are German; change any value there to adapt the theme to another language.

## Develop

```sh
pnpm install
pnpm livePreview   # render + serve at http://127.0.0.1:4321 with file-watch and SSE live-reload
pnpm buildPreview  # one-shot render, no server
pnpm typecheck     # tsc --noEmit
pnpm format        # prettier --check (handlebars templates are excluded — see .prettierignore)
pnpm format:fix
```

There is no test suite.

`pnpm livePreview` and `pnpm buildPreview` expect a Publii checkout at `../Publii` (sibling to this repo) with a site named `lines-and-shapes` whose theme is set to `lines-and-shapes` (lowercase).
The script forks Publii's renderer worker directly as a child process so iteration skips the Electron UI; see `dev.ts` for details.
