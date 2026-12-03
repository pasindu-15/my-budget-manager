# My Budget — iPhone PWA

Vite + React 18 + TypeScript, Dexie (IndexedDB), ExcelJS, vite-plugin-pwa. No backend. Spec: `docs/specs/2026-12-02-budget-manager-pwa-design.md` — update it when requirements change.

## Git
- `main` is production. Every change follows the `git-branching-strategy` skill: work on `feature/<slug>` cut from an up-to-date `main`, never commit to `main`, get my approval of the local changes before any PR, and I review, approve and merge the PR.

## Commands
- Node 22 is in `~/.local/node22/bin` (system Node 12 breaks npx): prefix with `export PATH="$HOME/.local/node22/bin:$PATH";`
- Tests: `npx vitest --run` · Build: `npm run build` · Dev server: `budget-dev` in `.claude/launch.json` (port 5180)
- Tests first (TDD) for behaviour changes; check UI at iPhone 16 Pro size (402×874).

## Privacy
- Never put my real budget figures in the repo. `*.xlsx` is git-ignored; tests and docs use the made-up month in `tests/helpers/oracle.ts` and `samples/`.
