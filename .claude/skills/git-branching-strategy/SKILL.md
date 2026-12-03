---
name: git-branching-strategy
description: Use when about to change code, docs or config in a git repository — before the first edit, before any commit, push or pull request, and whenever asked to commit, open a PR, merge, or "ship" work. Also use when on main and about to write anything.
---

# Git Branching Strategy

`main` is production-ready at all times. **The agent writes to `feature/*` branches only, never to `main`.** Violating the letter of these rules is violating the spirit of them.

| Stage | Who | What |
|---|---|---|
| 1. Branch | Agent | Update `main`, cut `feature/<slug>` |
| 2. Change + test | Agent | Edit, run tests/build, commit on `feature/<slug>` |
| 3. Local approval | **Person** | Reviews summary, diff, test result; says approved |
| 4. Pull request | Agent | Pushes the branch, opens a PR into `main` |
| 5. Review + approve | **Person** | On GitHub |
| 6. Merge | **Person** | Agent merges only under the merge rule |
| 7. Clean up | Agent | Updates `main`, deletes the branch |

## 1. Branch

```bash
git status --short
git switch main && git pull --ff-only origin main
git switch -c feature/<slug>
```

If `git status` shows changes that are this task's work, go straight to `git switch -c feature/<slug>` (they come along). Changes from other work: leave them uncommitted and say so, or ask.

`<slug>`: kebab-case, 2–5 words from the task (`feature/two-step-add-expense`). Fixes and docs use `feature/` too. If the task's branch exists, switch to it and `git merge main`.

## 2. Change and test

- Before every commit `git branch --show-current` must print `feature/…`. On `main`? `git switch -c feature/<slug>` first.
- Run the tests and build; commit only when they pass, or say plainly what fails.
- Stage only this task's files (`git add <paths>`, not `git add -A`) when the tree holds other work.

## 3. Local approval — wait

Show: branch name, short summary, `git diff main...HEAD --stat`, test/build result. Ask for approval and **wait**. Approval covers *this* diff only; any later change needs a new yes.

## 4. Pull request

```bash
git push -u origin feature/<slug>
gh pr create --base main --head feature/<slug> --title "<summary>" --body "<what changed, tests run, approved locally>"
```

No `gh`? Push, then give the link `<repo URL>/compare/main...feature/<slug>?expand=1` with a title and body to paste. Then stop.

## 6. Merge rule

Don't merge. Only if all hold: the person explicitly asks to merge **this** PR, `gh pr view <n> --json reviewDecision -q .reviewDecision` prints `APPROVED`, and checks pass → `gh pr merge <n> --merge --delete-branch`. Never `--admin`.

## 7. Clean up

```bash
git switch main && git pull --ff-only origin main && git branch -d feature/<slug>
```

## Never

Commit, push, merge, rebase or force-push to `main` · open the PR before stage 3 · merge without the merge rule · change branch protection.

| Thought | Reality |
|---|---|
| "One-line fix, straight to main" | Branch first. Size doesn't matter. |
| "They said *commit*" | Commit on `feature/<slug>`. |
| "They approved earlier" | New changes need a new yes. |
| "They can review it in the PR" | Local approval comes first. |
| "PR's approved, I'll merge for them" | Only when asked, under the merge rule. |
| "Push rejected, force it" | Stop and report. |
