# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

This is a Publii theme. For dev commands see `README.md`; the tooling lives in `scripts/` (start with `scripts/paths.ts` and `scripts/preview.ts`).

## Reference dependency: `reference/`

`pnpm reference` clones Publii's source (at the release pinned in `publii.version.json`) to `reference/Publii` and the latest official empty theme ([theme-Blank](https://github.com/GetPublii/theme-Blank)) to `reference/empty-theme`. The folder is **gitignored** (reference only — never modify or commit it) and is the source of truth for which Handlebars helpers, partials, context variables, and `config.json` fields Publii actually supports. Cross-reference it (and the docs at https://getpublii.com/dev/) before assuming an API exists.

If `reference/` is missing or you suspect it's out of date, re-run `pnpm reference` (it deletes and re-clones) rather than guessing or asking the user.

## How to work in this repo

- **Plan before you implement.** For anything beyond a trivial edit, explain the change you intend to make and what you'd touch, then wait for confirmation before editing files. Iterate on the plan if needed.
- **Keep changes local and understandable.** Prefer the smallest diff that solves the problem. Don't refactor neighboring code, introduce abstractions, or restructure files as a side effect of an unrelated change.
- **Increase cohesion as you go.** After a change, take a moment to consider whether related code now lives together. Move things that belong next to each other to be next to each other — this applies to Handlebars partials, JS helpers, and especially CSS rules, where the order of selectors should follow the logical order of the elements they style (e.g., `.topbar` rules before `.sidebar` rules if the topbar appears first in the markup).
