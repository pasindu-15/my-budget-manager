# My Budget Manager PWA — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline iPhone PWA that replaces the owner's monthly budget Excel workbook. It supports fast expense entry, monthly and yearly budgets, category management, Excel import and export, and backup.

**Architecture:** A static single-page app; all data lives in IndexedDB on the phone through Dexie. The pure domain modules (`src/domain/`) do every calculation and are unit-tested. The data layer (`src/db/`) enforces the month and category rules. The I/O layer (`src/io/`) handles Excel and backup. Screens (`src/ui/`) read through Dexie live queries. There is no backend and no router: tabs are React state.

**Tech Stack:** Node 22, Vite 5, React 18.3 + TypeScript 5, vite-plugin-pwa 0.20, Dexie 4 + dexie-react-hooks, ExcelJS 4.4, Vitest 2 + jsdom + @testing-library/react + fake-indexeddb.

**Spec:** `docs/specs/2026-12-02-budget-manager-pwa-design.md` (FR numbers below refer to it).

## Global Constraints

- **Node ≥ 20.** This Mac has Node 12.18 at `/usr/local/bin/node`, which is too old for Vite 5. Install a separate copy with `brew install node@22` and prefix every command with `export PATH="/usr/local/opt/node@22/bin:$PATH"`. Do not replace the system Node; ask the owner before installing.
- Currency is LKR, whole rupees. Display with `toLocaleString('en-US')` (`35,000`). Amounts are stored as integers.
- A budget month is a calendar month. `MonthId` = `'YYYY-MM'`; a budget year is Jan–Dec.
- **No personal figures in the repo.** `*.xlsx` is git-ignored, and test workbooks are built in code. The bundled defaults are category names with limit `0` (see Task 4 note).
- No `eval` or `Function()` anywhere (the expression parser is hand-written).
- Tap targets are ≥ 44px; respect `env(safe-area-inset-*)`.
- Colours: progress bar and amounts are **green** (`#1f9d55`) when spent ≤ limit or result ≥ 0, and **red** (`#d64545`) when over.
- All IDs are `crypto.randomUUID()`, except `MonthLine.id = \`${monthId}:${categoryId}\``.

## Review Focus

1. **The owner opens an earlier month that was never created** (e.g. October after importing November). They expect it to start from the nearest existing month's categories, not an empty or default list. → test in Task 4.
2. **An expense's date is edited into a month where its category was deleted.** The save should be blocked with a clear message, and the expense should not be lost or moved. → test in Task 5.
3. **A workbook expense row names a category missing from the Budget sheet** (typo, trailing space). It should be trimmed and matched, or else added with limit 0 and a warning. It must never be silently dropped. → test in Task 6.
4. **Restore is given the wrong file** (an .xlsx renamed, a newer schemaVersion, truncated JSON). Existing data must be untouched and an error shown. → test in Task 7.
5. **Keypad input like `1600++300`, a trailing `+`, `0`, or `5−10`.** Save is disabled and the live result shows the problem; the app never saves 0 or a negative. → tests in Task 2 and Task 9.

---

## File Structure

```
index.html, package.json, vite.config.ts, tsconfig.json, .gitignore, .nvmrc
public/icons/icon-192.png, icon-512.png, apple-touch-icon.png
src/main.tsx                     bootstrap, storage.persist()
src/App.tsx                      tab state, selected month, first-launch gate
src/domain/types.ts              entity types
src/domain/monthId.ts            month arithmetic & formatting
src/domain/expression.ts         keypad expression parser
src/domain/calc.ts               month view, progress, comparison, year summary
src/domain/format.ts             formatLKR
src/db/db.ts                     Dexie schema + meta helpers
src/db/defaults.ts               DEFAULT_CATEGORIES
src/db/months.ts                 ensureMonth, loadMonthView, listYear
src/db/categories.ts             add/rename/setLimit/delete/move
src/db/expenses.ts               add/update/delete/restore
src/db/hooks.ts                  useLiveQuery wrappers
src/io/importWorkbook.ts         parse + import Budget-YYYY-Mon.xlsx
src/io/exportWorkbook.ts         month → .xlsx Blob
src/io/backup.ts                 backup/restore/reminder
src/io/share.ts                  share sheet / download
src/ui/styles.css
src/ui/components/{ProgressBar,Keypad,TabBar,MonthNav,UndoToast,BackupBanner}.tsx
src/ui/screens/{MonthScreen,AddExpenseSheet,ExpenseListScreen,SummaryScreen,YearScreen,ManageScreen,MoreScreen,FirstLaunch}.tsx
tests/…                          mirrors src/, plus tests/helpers/makeWorkbook.ts
.github/workflows/deploy.yml
```

---

### Task 1: Project scaffold

**Files:** Create the project root files above, `src/main.tsx`, `src/App.tsx` (renders "My Budget"), and `tests/smoke.test.ts`.

**Interfaces:** Produces the `npm test`, `npm run dev` and `npm run build` scripts, and a Vitest config (`environment: 'jsdom'`, `setupFiles: ['fake-indexeddb/auto', '@testing-library/jest-dom/vitest']`).

- [ ] **Step 1:** Confirm with the owner, then run `brew install node@22`. Verify that `/usr/local/opt/node@22/bin/node -v` prints `v22.x`.
- [ ] **Step 2:** In the repo root, run `git init`. Write a `.gitignore` containing `node_modules`, `dist`, `*.xlsx`, `.DS_Store`. Write `.nvmrc` = `22`.
- [ ] **Step 3:** Scaffold with `npm create vite@5 . -- --template react-ts` (keep the existing `docs/`). Install `dexie@^4 dexie-react-hooks@^1 exceljs@^4.4.0`. Install as dev dependencies `vite-plugin-pwa@^0.20 vitest@^2 jsdom@^25 @testing-library/react@^16 @testing-library/jest-dom@^6 @testing-library/user-event@^14 fake-indexeddb@^6`.
- [ ] **Step 4:** Write `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)` plus `render(<App/>)` shows the text "My Budget".
- [ ] **Step 5:** Run `npm test -- --run`. Expected: 1 file passed. Run `npm run build`. Expected: `dist/` is created with no errors.
- [ ] **Step 6:** Commit with the message `chore: scaffold Vite React TS PWA project`.

---

### Task 2: Domain basics — types, months, formatting, expression parser

**Files:** Create `src/domain/{types,monthId,format,expression}.ts`. Test: `tests/domain/{monthId,format,expression}.test.ts`.

**Interfaces — Produces:**
```ts
// types.ts
export type MonthId = string;                       // 'YYYY-MM'
export type CategoryKind = 'variable' | 'fixed';
export interface Category { id: string; name: string; kind: CategoryKind; archivedFrom?: MonthId }
export interface Month { id: MonthId; createdAt: number }
export interface MonthLine { id: string; monthId: MonthId; categoryId: string; limit: number; sortOrder: number }
export interface Expense { id: string; monthId: MonthId; date: string; categoryId: string;
  amount: number; amountExpr?: string; note?: string; createdAt: number; updatedAt: number }
export interface Meta { key: 'meta'; schemaVersion: 1; onboarded: boolean;
  lastBackupAt?: number; backupBannerDismissedAt?: number; persistedStorage?: boolean }
// monthId.ts
export function monthIdOf(date: string | Date): MonthId
export function prevMonthId(m: MonthId): MonthId
export function nextMonthId(m: MonthId): MonthId
export function monthLabel(m: MonthId): string            // 'November 2026'
export function monthShort(m: MonthId): string            // 'Nov'
export function monthsOfYear(year: number): MonthId[]     // 12 ids
export function todayISO(now?: Date): string              // local date 'YYYY-MM-DD'
// format.ts
export function formatLKR(n: number): string              // 35000 → '35,000', -1445 → '-1,445'
// expression.ts
export type ExprResult = { ok: true; value: number } | { ok: false; error: string };
export function evaluateExpression(expr: string): ExprResult
```
Note: the spec's `Category.sortOrder` is dropped. Order lives only on `MonthLine`, which is what gets copied month to month.

- [ ] **Step 1: Write the failing tests.**
  - `monthId`: `prevMonthId('2026-01')==='2025-12'`; `nextMonthId('2026-12')==='2027-01'`; `monthLabel('2026-11')==='November 2026'`; `monthIdOf('2026-11-30')==='2026-11'`; `monthsOfYear(2026)` has length 12, first `'2026-01'`, last `'2026-12'`.
  - `format`: `formatLKR(504000)==='504,000'`; `formatLKR(-13450)==='-13,450'`; `formatLKR(0)==='0'`.
  - `expression`:
    - `'1500+250+380'`→2130; `'45*20'`→900; `'45×20'`→900; `'=1500-240'`→1260 (leading `=` stripped; `−` and `-` both accepted); `'2500+7000+3600+1500+2000+5000'`→21600; `'2+3×4'`→14 (× binds tighter)
    - not ok: `''`, `'1600++300'`, `'1600+'`, `'+5'`, `'abc'`, `'1.5'`
    - `'5-10'` → `{ok:true, value:-5}`. The sign is checked by the caller.
- [ ] **Step 2:** Run `npm test -- --run tests/domain`. Expected: FAIL (modules not found).
- [ ] **Step 3: Implement.** `evaluateExpression` is a tokenizer for integers and the operators `+ - − * × x`, followed by a two-level precedence evaluation (sum of products). Whitespace is ignored. Any other character gives `{ok:false,error:'Invalid character'}`, and a dangling operator gives `error:'Incomplete'`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: domain types, month helpers, LKR format, expression parser`.

---

### Task 3: Calculations

**Files:** Create `src/domain/calc.ts`. Test: `tests/domain/calc.test.ts`.

**Interfaces — Consumes:** the types from Task 2. **Produces:**
```ts
export interface Progress { pct: number | null; over: boolean; fill: number }   // fill 0..1
export function progress(spent: number, limit: number): Progress
export interface LineView { categoryId: string; name: string; kind: CategoryKind;
  limit: number; spent: number; left: number; progress: Progress; sortOrder: number }
export interface MonthView { monthId: MonthId; variable: LineView[]; fixed: LineView[];
  variableLimit: number; variableSpent: number; fixedTotal: number;
  totalBudget: number; totalSpent: number; result: number }
export function buildMonthView(monthId: MonthId, lines: MonthLine[],
  categories: Category[], expenses: Expense[]): MonthView
export interface Comparison { totalDelta: number;   // current.variableSpent - previous.variableSpent
  byCategory: { categoryId: string; name: string; delta: number }[] }   // only ids present in both
export function compareMonths(current: MonthView, previous?: MonthView): Comparison | null
export type ResultLabel = 'Balance' | 'Saved' | 'Overspent';
export function resultLabel(monthId: MonthId, result: number, todayMonth: MonthId): ResultLabel
export function yearSummary(months: MonthId[], views: Map<MonthId, MonthView>):
  { rows: { monthId: MonthId; result: number | null }[]; total: number }
```
Rules from spec §7 and FR-21/24:
- Fixed lines have `spent = limit` and `left = 0`.
- `pct = Math.round(spent/limit*100)`. When `limit === 0`: `pct = null`, `over = spent > 0`, `fill = over ? 1 : 0`.
- Otherwise `fill = Math.min(spent/limit, 1)` and `over = spent > limit`.
- `resultLabel` returns `'Balance'` when `monthId >= todayMonth`; otherwise `'Saved'` if `result >= 0`, else `'Overspent'`.
- `yearSummary.total` sums only the non-null results.
- Lines are sorted by `sortOrder`.

- [ ] **Step 1: Write the failing tests.** Build the §7 oracle in code: 14 variable lines and 3 fixed lines with the spec §9 limits, and one expense per category whose amount equals the oracle's Spent value. Assert:
  - `variableLimit===244000`, `variableSpent===219475`, `fixedTotal===260000`, `totalBudget===504000`, `totalSpent===479475`, `result===24525`
  - the Clothes line has `left===-13450`, `progress.pct===268`, `over===true`, `fill===1`
  - the Rent line has `pct===100`, `over===false`
  - `progress(0,0)` → `{pct:null, over:false, fill:0}`; `progress(10,0).over===true`
  - `compareMonths(nov, undefined)===null`. With an October view where Clothes spent 6,450 and everything else matches: `totalDelta===15000`, and the Clothes delta is `15000`.
  - `resultLabel('2026-11', 24525, '2026-12')==='Saved'`; `resultLabel('2026-12', -5, '2026-12')==='Balance'`
  - `yearSummary` over 2026 with only Nov present: `total===24525`, and the Jan row has `result===null`
- [ ] **Step 2:** Run `npm test -- --run tests/domain/calc.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the signatures above in `src/domain/calc.ts`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: budget calculations`.

---

### Task 4: Database, defaults and month creation

**Files:** Create `src/db/{db,defaults,months,hooks}.ts`. Test: `tests/db/months.test.ts`.

**Interfaces — Produces:**
```ts
// db.ts
export class BudgetDB extends Dexie {
  categories!: Table<Category, string>;      // '&id, name'
  months!: Table<Month, string>;             // '&id'
  monthLines!: Table<MonthLine, string>;     // '&id, monthId, categoryId'
  expenses!: Table<Expense, string>;         // '&id, monthId, categoryId, date'
  meta!: Table<Meta, string>;                // '&key'
}
export const db: BudgetDB;
export function getMeta(): Promise<Meta>                 // creates {schemaVersion:1, onboarded:false} if missing
export function updateMeta(patch: Partial<Meta>): Promise<void>
export function resetDb(): Promise<void>                 // clears all tables (tests + restore)
// defaults.ts
export const DEFAULT_CATEGORIES: { name: string; kind: CategoryKind; limit: number }[]
// months.ts
export function ensureMonth(monthId: MonthId): Promise<void>
export function loadMonthView(monthId: MonthId): Promise<MonthView | undefined>
export function monthHasData(monthId: MonthId): Promise<boolean>   // any lines or expenses
export function seedDefaults(monthId: MonthId): Promise<void>      // FirstLaunch "start with defaults"
// hooks.ts
export function useMonthView(monthId: MonthId): MonthView | undefined   // ensureMonth + live query
export function useMonthExpenses(monthId: MonthId): (Expense & { categoryName: string })[] | undefined
export function useMeta(): Meta | undefined
```
**Defaults note (privacy fix):** `DEFAULT_CATEGORIES` holds the spec §9 **names and kinds in order, with `limit: 0`**. The spec's no-personal-data rule (§10.3) wins over §9's figures. The owner's real limits arrive through the Excel import (FR-29).

**`ensureMonth` algorithm (FR-2, extended by Review Focus 1):**
1. If the month exists, return.
2. Choose a source month: the latest existing month earlier than `monthId`; if there is none, the earliest existing month after it.
3. If there is a source, copy its lines (keeping `limit` and `sortOrder`) for categories where `!archivedFrom || archivedFrom > monthId`.
4. If there is no month at all, create lines from `DEFAULT_CATEGORIES`, creating `Category` rows for them.
5. Write everything in a single Dexie transaction.

- [ ] **Step 1: Write the failing tests** (call `resetDb()` in `beforeEach`):
  - `ensureMonth('2026-11')` on an empty DB creates 17 lines, all with limit 0, in default order.
  - After setting Groceries' November limit to 40,000, `ensureMonth('2026-12')` gives December's Groceries limit 40,000.
  - A category with `archivedFrom:'2026-12'` is present in Nov and absent from a newly created Dec.
  - Review Focus 1: with only Nov existing, `ensureMonth('2026-10')` copies Nov's lines.
  - Calling `ensureMonth` twice does not duplicate lines.
  - `loadMonthView('2030-01')` returns `undefined` and does not create the month.
- [ ] **Step 2:** Run `npm test -- --run tests/db`. Expected: FAIL.
- [ ] **Step 3:** Implement `db.ts`, `defaults.ts`, `months.ts` and `hooks.ts`. `loadMonthView` reads lines, categories and expenses, then calls `buildMonthView`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: IndexedDB schema and month creation`.

---

### Task 5: Category and expense rules

**Files:** Create `src/db/categories.ts` and `src/db/expenses.ts`. Test: `tests/db/categories.test.ts` and `tests/db/expenses.test.ts`.

**Interfaces — Consumes:** Task 4. **Produces:**
```ts
export class DuplicateNameError extends Error {}
export class CategoryNotInMonthError extends Error {}
export class InvalidAmountError extends Error {}
// categories.ts
export function addCategory(monthId: MonthId, input: { name: string; kind: CategoryKind; limit: number }): Promise<string>
export function renameCategory(categoryId: string, name: string): Promise<void>
export function setLimit(monthId: MonthId, categoryId: string, limit: number): Promise<void>
export type DeleteOutcome = 'removed-now' | 'removed-from-next-month';
export function deleteCategory(monthId: MonthId, categoryId: string): Promise<DeleteOutcome>
export function moveCategory(monthId: MonthId, categoryId: string, dir: 'up' | 'down'): Promise<void>
// expenses.ts
export interface ExpenseInput { date: string; categoryId: string; amount: number; amountExpr?: string; note?: string }
export function addExpense(input: ExpenseInput): Promise<string>
export function updateExpense(id: string, input: ExpenseInput): Promise<void>
export function deleteExpense(id: string): Promise<Expense>        // returns row for undo
export function restoreExpense(e: Expense): Promise<void>
export function categoryUsage(): Promise<Map<string, number>>      // expense count per category, for picker ordering
```
Rules:
- **Names** are trimmed, and uniqueness is checked case-insensitively against categories that have lines in `monthId` (FR-5), raising `DuplicateNameError`.
- **`addCategory`** appends the category (`sortOrder` = max + 1 within its kind) to `monthId` **and to any already-created later months** (plan call, mirroring delete).
- **`renameCategory`** also checks uniqueness against the other categories' names.
- **`setLimit`** rejects negative or non-integer limits with `InvalidAmountError`.
- **`deleteCategory`** follows FR-8 exactly:
  - If the category has expenses in `monthId`, set `archivedFrom = nextMonthId(monthId)` and return `'removed-from-next-month'`.
  - Otherwise, delete the `monthId` line, set `archivedFrom = monthId`, and return `'removed-now'`.
  - In both cases, delete its lines in later months that have no expenses for it.
- **`addExpense` / `updateExpense`:**
  - `monthId = monthIdOf(date)`, then `ensureMonth`.
  - The category must have a line in that month, otherwise `CategoryNotInMonthError` (FR-19).
  - `amount` must be an integer > 0, otherwise `InvalidAmountError`.
  - `updateExpense` moves the expense to the new month on a date change (FR-17) and leaves the row unchanged if it throws.

- [ ] **Step 1: Write the failing tests:**
  - Adding "medical" when "Medical" already exists throws `DuplicateNameError`.
  - Adding in Nov when Dec already exists puts the category in both.
  - Renaming changes the name shown in the Nov `loadMonthView`.
  - Deleting in Dec with a Dec expense → `'removed-from-next-month'`: Dec still has the line, and a new Jan does not.
  - Deleting in Dec without expenses → `'removed-now'`: the Dec line is gone, Nov is unchanged (line and spent).
  - `moveCategory` up swaps `sortOrder` with the previous same-kind line.
  - `addExpense` with date `2026-12-05` creates Dec if it's missing and stores `monthId:'2026-12'`.
  - Amount 0 or -5 throws `InvalidAmountError`.
  - Review Focus 2: an expense in Dec for Lease. Lease is deleted in Jan (removed-now). `updateExpense` changing the date to `2027-01-03` throws `CategoryNotInMonthError`, and the row is still in Dec.
  - `deleteExpense` then `restoreExpense` gives back an identical row.
- [ ] **Step 2:** Run `npm test -- --run tests/db`. Expected: FAIL on the new tests.
- [ ] **Step 3:** Implement; each mutating function runs in one `db.transaction('rw', …)`.
- [ ] **Step 4:** Run the tests. Expected: all PASS.
- [ ] **Step 5:** Commit with the message `feat: category management and expense rules`.

---

### Task 6: Excel import

**Files:** Create `src/io/importWorkbook.ts` and `tests/helpers/makeWorkbook.ts`. Test: `tests/io/importWorkbook.test.ts`.

**Interfaces — Consumes:** Tasks 4–5. **Produces:**
```ts
export interface ParsedWorkbook {
  variable: { name: string; limit: number }[];
  fixed: { name: string; limit: number }[];
  expenses: { categoryName: string; amount: number; amountExpr?: string; note?: string; date?: string }[];
  warnings: string[];
}
export function parseBudgetWorkbook(data: ArrayBuffer): Promise<ParsedWorkbook>
export function monthIdFromFilename(filename: string): MonthId | null   // 'Budget-2026-Nov.xlsx' → '2026-11'
export class MonthHasDataError extends Error {}
export function importParsed(monthId: MonthId, parsed: ParsedWorkbook, opts: { replace: boolean }):
  Promise<{ expenseCount: number; warnings: string[] }>
// tests/helpers/makeWorkbook.ts
export function makeNovemberWorkbook(opts?: { extraExpense?: { category: string; amount: number } }): Promise<ArrayBuffer>
```
How parsing works (FR-29), matching the real file's layout:
- **Budget sheet, column A/B:**
  - Rows after A=`'Variable Expenses'` are variable lines until the first row where A is blank or B is a formula.
  - Rows after A=`'Fixed Expenses'` are fixed lines on the same rule.
  - Names are trimmed.
- **Expenses sheet, from row 2:**
  - Rows with blank B are skipped.
  - Amount: if the cell value is a number, use it. If it's `{formula, result}`, the amount is `Math.round(result)` and `amountExpr` is `formula` without a leading `=`.
  - D is the note. A is the date when it's a `Date`, written as local `YYYY-MM-DD`.
- **`importParsed`:**
  - If `monthHasData(monthId)` and `!replace`, throw `MonthHasDataError`. With replace, delete the month's lines and expenses first.
  - Match categories by trimmed, case-insensitive name to existing non-archived categories, otherwise create them.
  - Write lines in sheet order.
  - Expense categories missing from the Budget sheet are created as variable with limit 0 and a warning: `Added category "X" with limit 0`.
  - Missing dates become `${monthId}-01`. A date outside `monthId` is set to the 1st, with a warning.
  - Set `meta.onboarded = true`.

`makeNovemberWorkbook` builds, with ExcelJS, a workbook in exactly the real layout. It uses the §7 oracle limits and per-category spend split across at least 2 rows, with at least one formula cell (`{formula:'1500+250+380', result:2130}`) and the Credit Card name written with a trailing space.

- [ ] **Step 1: Write the failing tests:**
  - parse → 14 variable and 3 fixed entries; the name `'Credit Card installments'` is trimmed; the formula row has `amountExpr==='1500+250+380'` and amount 2130.
  - import into `'2026-11'` → `loadMonthView` matches the §7 oracle (`variableSpent 219475`, `result 24525`), and every expense has `date==='2026-11-01'`.
  - Importing again without replace throws `MonthHasDataError`; with replace, the expense count is unchanged (no duplicates).
  - Review Focus 3: `extraExpense:{category:'Medical ', amount:500}` → a warning is returned, a Medical line with limit 0 exists, and spent is 500.
  - `monthIdFromFilename('Budget-2026-Nov.xlsx')==='2026-11'`; `monthIdFromFilename('foo.xlsx')===null`.
  - An optional test reads `../../Budget-2026-Nov.xlsx` when it exists (`it.skipIf(!exists)`), checks the import against that workbook's own Summary sheet (row 17), and never prints or stores the data.
- [ ] **Step 2:** Run `npm test -- --run tests/io`. Expected: FAIL.
- [ ] **Step 3:** Implement. Load ExcelJS with `await import('exceljs')` so it stays out of the main bundle.
- [ ] **Step 4:** Run the tests. Expected: PASS, including the real-file test on the owner's machine.
- [ ] **Step 5:** Commit with the message `feat: import budget workbook`.

---

### Task 7: Excel export, backup, restore, share

**Files:** Create `src/io/{exportWorkbook,backup,share}.ts`. Test: `tests/io/{exportWorkbook,backup}.test.ts`.

**Interfaces — Produces:**
```ts
// exportWorkbook.ts
export function monthFileName(m: MonthId): string            // 'Budget-2026-Nov.xlsx'
export function buildMonthWorkbook(monthId: MonthId): Promise<Blob>
// backup.ts
export interface BackupFile { app: 'my-budget-manager'; schemaVersion: 1; exportedAt: string;
  categories: Category[]; months: Month[]; monthLines: MonthLine[]; expenses: Expense[] }
export class BackupFormatError extends Error {}
export class BackupVersionError extends Error {}
export function createBackup(): Promise<BackupFile>
export function backupFileName(now?: Date): string           // 'budget-backup-2026-12-02.json'
export function restoreBackup(raw: string): Promise<void>
export function needsBackupReminder(meta: Meta, now: number): boolean
// share.ts
export function shareOrDownload(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'>
```
Rules:
- **Export** (FR-30) has three sheets named exactly `Budget`, `Expenses` and `Summary`:
  - **Budget:** a "Variable Expenses" section, then an `Expences` total, a "Fixed Expenses" section, a `Comitments` total, and `Final`. The owner's original row labels are kept on purpose.
  - **Expenses:** Date, Category, Amount, Description. The amount is written as `{formula: amountExpr, result: amount}` when `amountExpr` is present.
  - **Summary:** Category, Limit, Expenses, Remaining, with plain values.
- **Restore:**
  - Parse the JSON. Bad JSON, or `app` missing or wrong, throws `BackupFormatError`.
  - A `schemaVersion` other than 1 throws `BackupVersionError`.
  - Only after validation: `resetDb()` and bulk-add everything in one transaction, then set `meta.onboarded=true`.
- **`createBackup`** does not change meta. The caller sets `lastBackupAt` only when `shareOrDownload` returns something other than `'cancelled'`.
- **`needsBackupReminder`** is true when (`lastBackupAt` is missing or more than 30 days ago) **and** (`backupBannerDismissedAt` is missing or more than 7 days ago). The 7-day snooze is a plan call.
- **`shareOrDownload`:** if `navigator.canShare?.({files:[file]})`, use `navigator.share`, mapping `AbortError` to `'cancelled'`. Otherwise use a temporary `<a download>`.

- [ ] **Step 1: Write the failing tests:**
  - Export the imported fixture month, read it back with ExcelJS: the sheet names are as above, the Summary Clothes row is `[ 'Clothes', 8000, 21450, -13450 ]`, and the expense formula cell is preserved.
  - Round trip: `createBackup` → `restoreBackup(JSON.stringify(b))` on a reset DB → `loadMonthView('2026-11').result===24525`.
  - Review Focus 4: `restoreBackup('PK\u0003\u0004…')` throws `BackupFormatError`; `{...b, schemaVersion: 2}` throws `BackupVersionError`. In both cases the existing Nov data is still present.
  - `needsBackupReminder`: never backed up → true; backed up 10 days ago → false; 31 days ago but dismissed 2 days ago → false.
- [ ] **Step 2:** Run `npm test -- --run tests/io`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: excel export, backup and restore`.

---

### Task 8: App shell and Month screen

**Files:** Create `src/ui/styles.css`, `src/ui/components/{ProgressBar,TabBar,MonthNav}.tsx`, `src/ui/screens/MonthScreen.tsx`, and modify `src/App.tsx`. Test: `tests/ui/ProgressBar.test.tsx` and `tests/ui/MonthScreen.test.tsx`.

**Interfaces — Consumes:** `useMonthView`, `formatLKR`, `todayISO`, `monthIdOf`. **Produces:**
```ts
type Tab = 'month' | 'summary' | 'year' | 'manage';
// App holds: tab, selectedMonth (MonthId, starts at monthIdOf(todayISO())), addSheet: { open: boolean; categoryId?: string }
export function ProgressBar(p: { progress: Progress }): JSX.Element   // role="progressbar", data-over
export function MonthNav(p: { monthId: MonthId; onChange(m: MonthId): void }): JSX.Element
export function MonthScreen(p: { monthId: MonthId; onAdd(categoryId?: string): void; onShowExpenses(): void }): JSX.Element
```
What it shows:
- **Header:** month name and `Budget left` = `view.result`, green or red.
- **Rows** (FR-21): name, bar, `pct%` or `—`/`Over`, and `spent / limit`. Tapping a row calls `onAdd(categoryId)`.
- **Fixed section** (FR-22): collapsed, showing the total.
- A floating "+ Add expense" button above the tab bar, and a "View expenses" button.
- `MonthNav` ‹ › arrows; tapping the label opens a native `<input type="month">`.

- [ ] **Step 1: Write the failing tests:**
  - `ProgressBar` with `progress(31200,35000)` → `data-over="false"`, the bar uses the green class, and the text shows `89%`.
  - With `progress(21450,8000)` → red class and `268%`; the bar width style is `100%`.
  - `MonthScreen` on the seeded fixture month shows `Budget left` `24,525`. Clicking the "Groceries" row calls `onAdd` with Groceries' id.
- [ ] **Step 2:** Run `npm test -- --run tests/ui`. Expected: FAIL.
- [ ] **Step 3:** Implement. Make it mobile-first: max-width 480px, centred, system font stack, safe-area padding on the tab bar and header.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run `npm run dev` and check at 390×844 in the Browser pane: rows are readable and the + button is reachable.
- [ ] **Step 5:** Commit with the message `feat: app shell and month screen`.

---

### Task 9: Add / edit expense sheet with keypad and undo

**Files:** Create `src/ui/components/{Keypad,UndoToast}.tsx` and `src/ui/screens/AddExpenseSheet.tsx`, and modify `src/App.tsx`. Test: `tests/ui/AddExpenseSheet.test.tsx`.

**Interfaces — Consumes:** `evaluateExpression`, `addExpense`, `updateExpense`, `deleteExpense`, `categoryUsage`, `CategoryNotInMonthError`. **Produces:**
```ts
export function Keypad(p: { value: string; onChange(v: string): void }): JSX.Element
// keys: 7 8 9 ⌫ / 4 5 6 × / 1 2 3 − / 0 000 + ; aria-labels 'times', 'minus', 'plus', 'backspace'
export function AddExpenseSheet(p: { monthId: MonthId; categoryId?: string; expense?: Expense;
  onClose(): void; onSaved(undo: () => Promise<void>, message: string): void }): JSX.Element
export function UndoToast(p: { message: string; onUndo(): void; onTimeout(): void }): JSX.Element // 5000 ms
```
Behaviour:
- The category grid is ordered by `categoryUsage` descending, then by sortOrder, and shows only the variable lines of the target month. The preselected category is highlighted.
- Date: `<input type="date">`, defaulting to `todayISO()` when `monthId` is the current month, otherwise the 1st of `monthId`.
- The live result line shows `= 2,130`. Errors show `Incomplete`, `Invalid character` or `Must be more than 0`, and **Save is disabled unless value > 0**.
- In edit mode, the keypad starts with `expense.amountExpr ?? String(expense.amount)`.
- Save calls `addExpense`/`updateExpense`, then `onSaved(undoFn, 'Saved 2,130 to Groceries')`. Undo deletes the new expense, or restores the previous row for an edit.
- `CategoryNotInMonthError` shows inline: `"<name>" isn't in <Month YYYY>. Pick another category or date.`
- The note is a plain text input. The system keyboard is never used for the amount: the amount display is not an `<input>`.

- [ ] **Step 1: Write the failing tests:**
  - Typing `1500+250+380` via the keypad buttons shows `= 2,130`; Save stores an expense with `amount 2130` and `amountExpr '1500+250+380'`.
  - Review Focus 5: for `1600++300`, a trailing `+`, `0` and `5−10`, Save is disabled each time and the matching error is shown.
  - Opened with `categoryId` set → that category is selected.
  - Edit mode with `amountExpr '45*20'` → the display shows `45×20`.
  - Clicking undo after save → the expense count goes back to the starting value.
- [ ] **Step 2:** Run `npm test -- --run tests/ui/AddExpenseSheet.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement the sheet as a bottom sheet (fixed, 90vh). The keypad buttons are at least 56px tall.
- [ ] **Step 4:** Run the tests. Expected: PASS. Manual check at 390×844: add an expense in about 4 taps from the Month screen.
- [ ] **Step 5:** Commit with the message `feat: add/edit expense with keypad and undo`.

---

### Task 10: Expense list

**Files:** Create `src/ui/screens/ExpenseListScreen.tsx` and modify `src/App.tsx`. Test: `tests/ui/ExpenseListScreen.test.tsx`.

**Interfaces — Consumes:** `useMonthExpenses`, `deleteExpense`, `restoreExpense`, `AddExpenseSheet` (edit mode), `UndoToast`. **Produces:** `ExpenseListScreen(p: { monthId: MonthId; onBack(): void; onEdit(e: Expense): void })`.

Behaviour (FR-18):
- Expenses are grouped by date, newest first, each group headed `Tue 2 Dec` with a day total.
- A category filter `<select>` offers "All" plus the month's categories.
- Each row shows the category, the note, and the amount, with the `amountExpr` shown small when present.
- Tap a row to edit it. Swipe left by more than 80px (pointer events) to reveal a red Delete button; delete shows the UndoToast. Each row also has a ⋯ button with Edit and Delete, so delete stays reachable without swiping (accessibility).

- [ ] **Step 1: Write the failing tests:**
  - The fixture month shows one group `Sun 1 Nov`.
  - Filtering "Clothes" shows only Clothes rows, and the total is `21,450`.
  - ⋯ → Delete removes the row; Undo brings it back.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: expense list with edit, swipe delete and undo`.

---

### Task 11: Summary and Year screens

**Files:** Create `src/ui/screens/{SummaryScreen,YearScreen}.tsx`. Test: `tests/ui/{SummaryScreen,YearScreen}.test.tsx`.

**Interfaces — Consumes:** `loadMonthView`, `compareMonths`, `resultLabel`, `yearSummary`, `monthsOfYear`, `ProgressBar`, `MonthNav`. **Produces:** `SummaryScreen(p: { monthId: MonthId; onChangeMonth(m: MonthId): void })` and `YearScreen(p: { year: number; onChangeYear(y: number): void; onOpenMonth(m: MonthId): void })`.

Behaviour:
- **Summary** (FR-23–25):
  - The result banner reads `Saved: 24,525` (green), `Overspent: 31,800` (red, absolute value), or `Balance: 118,600`.
  - The comparison line reads `vs October: ▲ 15,000 more spent` or `▼ … less spent`, and is hidden when there's no previous month.
  - The table has a row per variable category (limit, spent, left, bar), plus Variable total, Fixed commitments and Overall rows.
  - Each category row shows a small `▲/▼ delta` when it has a comparison entry.
- **Year** (FR-26–28):
  - The header shows the year with ‹ › and `Year total: Saved X` or `Overspent X`.
  - There are 12 rows: `Nov  Saved: 24,525`, months not yet created show `—`, and the current month uses the "Balance" label.
  - Tapping a created month calls `onOpenMonth`.

- [ ] **Step 1: Write the failing tests:**
  - Summary for the fixture Nov with today in Dec → `Saved: 24,525`, and the Clothes row shows `-13,450` in red.
  - With an Oct month where Clothes spent 6,450 → the text `▲ 15,000 more spent`.
  - Year 2026 with only Nov → 11 `—` rows, and `Year total: Saved 24,525`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Views load with `useLiveQuery(() => loadMonthView(...))`; Summary and Year never create months.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: summary and year screens`.

---

### Task 12: Manage screen

**Files:** Create `src/ui/screens/ManageScreen.tsx`. Test: `tests/ui/ManageScreen.test.tsx`.

**Interfaces — Consumes:** Task 5's category functions and errors, plus `useMonthView`. **Produces:** `ManageScreen(p: { monthId: MonthId; onChangeMonth(m: MonthId): void })`.

Behaviour (FR-5–11):
- There are two sections, "Day-to-day categories" and "Fixed commitments", each with a [+] button and rows showing `name   limit ›`.
- Tapping a row opens an edit panel with: a name field (rename), a limit field (`inputmode="numeric"`; plain numbers are fine here), ↑ ↓ buttons, and Delete.
- The delete confirmation text depends on whether the category has expenses this month:
  - With expenses: `"<name>" has expenses in <Month>. It stays this month and is removed from <Next month> onwards. Past months keep it.`
  - Without: `Remove "<name>" from <Month> onwards? Past months keep it.`
- The footer shows the totals `Day-to-day 244,000 · Fixed 260,000 · Total 504,000` (FR-11).
- Duplicate names show the inline error `A category with this name already exists.`

- [ ] **Step 1: Write the failing tests:**
  - The fixture month footer shows `Total 504,000`.
  - Adding "Medical" with 5,000 makes the footer read `Total 509,000`.
  - Adding "groceries" shows the duplicate error.
  - Deleting Lease (no expenses) shows the "from November onwards" text; after confirming, Lease is gone and the footer drops by 60,000.
  - Renaming Amma to "Mother" updates the row.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat: manage categories and commitments`.

---

### Task 13: More menu, first launch, backup banner

**Files:** Create `src/ui/screens/{MoreScreen,FirstLaunch}.tsx` and `src/ui/components/BackupBanner.tsx`, and modify `src/App.tsx` and `src/main.tsx`. Test: `tests/ui/{FirstLaunch,MoreScreen}.test.tsx`.

**Interfaces — Consumes:** `parseBudgetWorkbook`, `monthIdFromFilename`, `importParsed`, `MonthHasDataError`, `buildMonthWorkbook`, `monthFileName`, `createBackup`, `backupFileName`, `restoreBackup`, `needsBackupReminder`, `shareOrDownload`, `seedDefaults`, `useMeta`, `updateMeta`. **Produces:** `MoreScreen(p: { monthId: MonthId; onClose(): void })`, `FirstLaunch()`, `BackupBanner()`.

Behaviour:
- **FirstLaunch** (FR-34) is shown while `meta.onboarded === false`. It offers:
  - **Import my Excel file**: `<input type="file" accept=".xlsx">`. The month is guessed from the filename, otherwise a month picker is shown. On success it shows `Imported N expenses into November 2026` plus any warnings.
  - **Start with default categories**: calls `seedDefaults(currentMonth)`, then sets `onboarded`.
  - It also shows the line: `For the best experience, tap Share → Add to Home Screen in Safari.` (hidden when `matchMedia('(display-mode: standalone)')` matches).
- **More** (the ⋯ button in the header) offers: Import Excel into this month (on `MonthHasDataError`, confirm `Replace all data in <Month>?`), Export this month (.xlsx), Back up now (on success, set `lastBackupAt = Date.now()`), and Restore from backup (confirm `This replaces ALL data in the app. Continue?`; errors show `This isn't a valid backup file.` or `This backup is from a newer version of the app.`).
- **BackupBanner** on the Month screen appears when `needsBackupReminder`. Its text is `It's been a while since your last backup.`, with [Back up now] and ✕; ✕ sets `backupBannerDismissedAt`.
- **main.tsx:** `navigator.storage?.persist?.()` once on launch; store the result in `meta.persistedStorage`.

- [ ] **Step 1: Write the failing tests:**
  - FirstLaunch with a `makeNovemberWorkbook()` File named `Budget-2026-Nov.xlsx` → the success text names November 2026, and `meta.onboarded` becomes true.
  - More → Restore with an invalid file → the error text appears, and the data is unchanged.
  - The banner is shown for a fresh meta and hidden after ✕.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run the full suite with `npm test -- --run`: all green.
- [ ] **Step 5:** Commit with the message `feat: first launch, import/export/backup UI, backup reminder`.

---

### Task 14: PWA install, offline, deploy

**Files:** Modify `vite.config.ts` and `index.html`. Create `public/icons/*` and `.github/workflows/deploy.yml`.

**Interfaces — Produces:** The production build at `https://<owner>.github.io/<repo>/`.

- [ ] **Step 1: Configure `VitePWA`.**
  - `registerType: 'autoUpdate'`
  - manifest: `name: 'My Budget'`, `short_name: 'Budget'`, `display: 'standalone'`, `start_url: '.'`, `theme_color: '#1f9d55'`, `background_color: '#ffffff'`, 192 and 512 icons
  - `workbox.globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}']`
- [ ] **Step 2:** Set `base: process.env.BASE_PATH ?? '/'` in `vite.config.ts`.
- [ ] **Step 3:** Update `index.html`:
  - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
  - `apple-mobile-web-app-capable=yes`
  - `apple-mobile-web-app-status-bar-style=default`
  - `<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">` (180×180)
- [ ] **Step 4: Icons.** Generate simple icons: a green rounded square with a white "Rs" mark, as PNGs at 180, 192 and 512.
- [ ] **Step 5: Verify locally.** Run `npm run build && npx vite preview`. In the Browser pane, check that the manifest loads with no console errors and the service worker is registered. Stop the server, reload, and confirm the app still loads (offline from cache).
- [ ] **Step 6:** Write the GitHub Actions workflow `deploy.yml`:
  - triggers on push to `main`
  - Node 22: `npm ci`, `npm test -- --run`, `BASE_PATH=/<repo>/ npm run build`
  - `actions/upload-pages-artifact`, then `actions/deploy-pages`
- [ ] **Step 7:** Commit with the message `feat: PWA manifest, icons, GitHub Pages deploy`.
- [ ] **Step 8 (owner's go-ahead required):** Create the GitHub repo, push, and enable Pages ("GitHub Actions" source). This publishes the code publicly; confirm with the owner first. Confirm `git ls-files | grep -i xlsx` prints nothing before pushing.
- [ ] **Step 9 (owner, on iPhone):**
  1. Open the URL in Safari → Share → Add to Home Screen.
  2. Open the app from the Home Screen and import `Budget-2026-Nov.xlsx` from Files.
  3. Check that Summary matches the Excel file's Summary sheet.
  4. Add a test expense in airplane mode.
  5. Back up to iCloud Drive.

---

## Spec coverage check

| Spec | Task |
|---|---|
| FR-1–4 months | 4, 8 |
| FR-5–11 categories | 5, 12 |
| FR-12–19 expenses | 5, 9, 10 |
| FR-20–22 home | 8 |
| FR-23–25 summary | 3, 11 |
| FR-26–28 year | 3, 11 |
| FR-29 import | 6, 13 |
| FR-30–33 export/backup | 7, 13 |
| FR-34 first launch | 13 |
| §7 oracle | 3, 6, 7 |
| §10.2 iPhone specifics | 8, 9, 13, 14 |
| §10.3 privacy | Global, 1, 4, 14 |
