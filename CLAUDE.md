# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

This is a Publii theme. For repo layout, dev commands, and how the preview loop works, see `README.md` and the comments in `dev.ts`.

## Reference dependency: `theme-Blank/`

A local checkout of Publii's official Blank theme should sit at `theme-Blank/` in the repo root. It is **gitignored** (reference only — never modify or commit it) and is the source of truth for which Handlebars helpers, partials, context variables, and `config.json` fields Publii actually supports. Cross-reference it before assuming an API exists.

If `theme-Blank/` is missing, **stop and tell the user** rather than guessing — the rest of the work depends on this reference being trustworthy. If you suspect it's out of date, check with git against the Publii checkout (e.g. diff `theme-Blank/` against the blank theme in `../Publii`) rather than asking the user.

## How to work in this repo

- **Plan before you implement.** For anything beyond a trivial edit, explain the change you intend to make and what you'd touch, then wait for confirmation before editing files. Iterate on the plan if needed.
- **Keep changes local and understandable.** Prefer the smallest diff that solves the problem. Don't refactor neighboring code, introduce abstractions, or restructure files as a side effect of an unrelated change.
- **Increase cohesion as you go.** After a change, take a moment to consider whether related code now lives together. Move things that belong next to each other to be next to each other — this applies to Handlebars partials, JS helpers, and especially CSS rules, where the order of selectors should follow the logical order of the elements they style (e.g., `.topbar` rules before `.sidebar` rules if the topbar appears first in the markup).
