# My Budget Manager — iPhone PWA: Requirements & Design

*Date: 2026-12-02 · Status: draft for approval*
*Source example: `Budget-2026-Nov.xlsx` (sheets: Budget, Expenses, Summary)*

---

## 1. Intent — why this exists

The owner manages a monthly household budget in Excel. Excel on a phone is awkward, so expenses get logged late and in batches (the November sheet has **no dates at all** and many amounts typed as sums like `=1500+250+380`).

The app replaces that workbook with a phone-first app on the owner's iPhone:

- **The #1 job:** add an expense in a few seconds, at the moment of spending — pick a category, type the amount, save.
- **The #2 job:** a few times a month, see how much of the budget is left, which categories are over, and how this month compares with last month.
- **The #3 job:** manage the budget month by month and year by year — limits and categories change over time, past months stay as they were.

**Success looks like:** the owner stops using the Excel file, logs expenses the same day, and can answer "am I on track this month?" in one glance.

## 2. Users & constraints

| Item | Decision |
|---|---|
| Users | **One person**, no accounts, no login |
| Device | **One iPhone**, Safari, installed via *Add to Home Screen* |
| Connectivity | Must work fully **offline** |
| Data location | **On the phone only** (no server, no cloud database) |
| Currency | LKR, whole rupees, shown with thousand separators (e.g. `35,000`) |
| Budget month | **Calendar month** (1st to last day); a budget year is Jan–Dec |
| Cost | Free to run (static hosting only) |

## 3. Goals, non-goals, anti-goals

**Goals**
- Fast expense entry, including Excel-style sums in the amount (`1500+250+380`, `45*20`).
- Monthly budgets with editable limits; new months start from the previous month's limits.
- Full category management (add, rename, edit limit, delete) without changing history.
- Clear progress per category: a bar plus percentage, green until full, red when over.
- Month-end result (total saved or overspent) and a year view.
- Excel export in the familiar layout, plus backup and restore so data survives a phone change.
- Add a whole supermarket bill at once from a screenshot of a Keells e-bill; the app sorts its items into categories (§6.9).

**Non-goals (not in this version)**
- Income or salary tracking. "Left" always means *budget minus spending*, the same as the Excel.
- Multiple devices, sync, sharing, or multiple users.
- Carrying leftover or overspent amounts into the next month.
- Bank or SMS integration, recurring auto-expenses.
- Photos of paper receipts, PDFs, and bills from other shops. Bill reading is designed for Keells e-bill screenshots (§6.9); anything else may partly work but isn't promised.
- Android or desktop optimisation (it will work there, but it's designed for iPhone).

**Anti-goals (failure even if it "works")**
- Adding an expense takes more taps than opening Excel would.
- Deleting or renaming a category changes what a past month showed.
- Data is silently lost and the owner had no reminder to back up.
- Personal budget figures become publicly visible on the internet (see §10.3).

## 4. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Plain HTML/CSS/JS + IndexedDB** | Smallest app with no build tooling, but around 6 screens of hand-wired DOM code gets hard to change. | Rejected |
| **B. React + TypeScript + Vite PWA + Dexie (IndexedDB) + ExcelJS, static hosting** | Slightly more setup. Clean screens and components, testable calculation logic, easy to extend. | **Chosen** |
| Native iOS app (Swift) | Needs a paid Apple developer account or re-signing every 7 days. The owner asked for a PWA. | Ruled out |
| Backend or cloud DB (Firebase, Supabase) | Only useful for sync, and it's one phone. Adds an account, cost and privacy exposure. | Ruled out |

The owner asked for the recommended way; B is that recommendation.

### 4.1 Reading bill images (added 2026-12-03)

| Approach | Trade-off | Verdict |
|---|---|---|
| **On-device text recognition (Tesseract, WebAssembly)** | Private, offline, free; no server. Slower (seconds), about 8 MB downloaded once, and reliable only on clean screenshots. | **Chosen** |
| Cloud AI image reading (e.g. Claude vision) | Most accurate, also reads paper receipts and other shops. Needs internet, a paid API key and a small server to hide it; the bill leaves the phone. | Kept as a later option |
| iOS Live Text, copy and paste | Excellent recognition, but a web app can't call it; the owner would copy the text out of Photos by hand. | Rejected |

**Feasibility check (2026-12-03).** On a real Keells e-bill screenshot with 20 items, on-device reading of the *unprepared* image parsed 0 of 20 item lines (decimal points lost, the Nexus card text mixed into rows). After preparation (FR-36) it read **20 of 20 amounts**, the bill date and both totals, and the items summed exactly to Total Gross. Reading took 14–40 seconds on a Mac; speed on the iPhone is not yet measured.

## 5. Concepts & data model

```
Category          — a budget line that lives across months
  id, name, kind: 'variable' | 'fixed', sortOrder,
  archivedFrom?: 'YYYY-MM'   (first month it no longer appears in)

Month             — one budget month
  id: 'YYYY-MM', createdAt

MonthLine         — a category's limit in a specific month (a snapshot)
  monthId, categoryId, limit (integer LKR), sortOrder

Expense
  id, monthId, date ('YYYY-MM-DD'), categoryId,
  amount (integer LKR), amountExpr? (e.g. '1500+250+380'),
  note?, billRef? (e.g. 'keells:1000001:2026-11-14'), createdAt, updatedAt

ItemRule          — a learned "this bill item goes to this category" (FR-41)
  id ('code:935008' or 'name:chicken full breast skinless'),
  categoryId, label (the item as read, shown in Manage), updatedAt

Meta
  schemaVersion, lastBackupAt?, persistedStorageGranted
```

- **Variable** = the day-to-day categories (Utilities … Other). They are tracked against expenses.
- **Fixed** = commitments (Personal Loan, Lease, Housing Loan). They are counted as **fully spent** every month, as in the Excel Summary. Expenses are not logged against them.
- `billRef` and `ItemRule` arrive with schema version 2 (§6.9). Version-1 backups still restore; they simply have no rules.
- A month's list of categories is its set of `MonthLine`s. This is what keeps past months unchanged when categories are deleted.
- Names are stored once on `Category`, so a **rename shows everywhere, including past months**. *(Owner's call that renaming is allowed; showing the new name in past months is Claude's call.)*

## 6. Functional requirements

### 6.1 Months

- **FR-1** On launch, the app opens the **current calendar month**. If that month doesn't exist yet, it is created automatically (FR-2).
- **FR-2** A new month is created by copying the `MonthLine`s (categories and limits) of the **most recent earlier month**, leaving out categories archived for that month. If there is no earlier month, it starts from the default list (§9).
- **FR-3** The owner can move to the previous or next month (‹ ›) and pick any month or year. Moving to a future month that doesn't exist creates it under FR-2.
- **FR-4** Past months stay **fully editable**: limits, expenses, and adding a forgotten expense.

### 6.2 Categories & fixed commitments (Manage screen)

The Manage screen works on the **selected month**.

- **FR-5 Add** a variable category or fixed commitment, with a name and a limit. It is added to the selected month, and later months copy it under FR-2. Names must be unique (case-insensitive, trimmed).
- **FR-6 Rename.** It applies to the category everywhere (see §5).
- **FR-7 Edit limit.** It changes the selected month only. Months created afterwards copy it under FR-2.
- **FR-8 Delete.** It never changes earlier months.
  - If the category **has expenses in the selected month**, it stays in that month and disappears from the next month (`archivedFrom` = next month).
  - If it **has no expenses** in the selected month, it is removed from that month now (`archivedFrom` = selected month).
  - It is also removed from any already-created **later** months where it has no expenses.
  - A confirmation dialog explains this: "Past months keep it."
- **FR-9** Fixed commitments are deleted by hand when paid off. There are no end dates.
- **FR-10 Reorder** categories (drag handle or up/down buttons). The order is copied to new months.
- **FR-11** The Manage screen shows totals: variable total, fixed total, and overall budget (Budget sheet rows 19, 25 and 27).

### 6.3 Adding & editing expenses (the core flow)

> **Amended 2026-12-03 (owner request):** adding is now two steps, category names are larger, and the Add button moved into the bottom bar so it never covers figures.

- **FR-12** A large **+ Add** button sits in the centre of the bottom bar, so it is within thumb reach on every tab and never covers a figure.
- **FR-13** Tapping a category row on Home opens Add with **that category already chosen**, so it goes straight to step 2.
- **FR-14** Adding is two steps:
  1. **Pick a category.** A sheet shows only the day-to-day categories as large tiles (name at 19pt or more, most-used first), each with what is left in it this month. Nothing else is on this sheet.
  2. **Enter the amount.** Tapping a category opens a popup titled with that category's name. It holds the amount and keypad (FR-15), the date (defaults to **today**, changeable), an optional note and **Save**. A **Change** link goes back to step 1 without losing the amount.

  Editing an existing expense opens step 2 directly.
- **FR-15 Amount entry uses a custom on-screen keypad**: digits, `+`, `−`, `×`, backspace, and a live result. The iPhone's numeric keyboard has no `+` key, so the system keyboard can't support Excel-style sums. The typed expression is saved as `amountExpr`, and the result (a positive whole number) as `amount`. Invalid or zero results block saving.
- **FR-16** After **Save**, the app returns to the previous screen and shows a confirmation with **Undo** for about 5 seconds.
- **FR-17** An expense is saved to the month of its **date**. Changing the date to another month moves it there.
- **FR-18 Expense list** for a month: grouped by date (newest first) and filterable by category. Tap to edit (the keypad shows the original expression). Swipe left to delete, with Undo.
- **FR-19** An expense can only use a category that exists in that month.

### 6.4 Home / month view

- **FR-20** The header shows the month, and **Budget left** = sum of variable limits − sum of variable spending. It is green when ≥ 0 and red when < 0.
- **FR-21** There is one row per variable category, each showing:
  - the name
  - a **progress bar**: **green while spent ≤ limit, red when spent > limit**; the bar is capped at full width when over
  - a **percentage**: `round(spent / limit × 100)`
  - `spent / limit`
  - If the limit is 0: show "—" when nothing is spent, and "Over" in red when something is spent.
- **FR-22** Fixed commitments appear in a collapsed section showing their total, counted as paid.

### 6.5 Summary

- **FR-23** For the selected month, a table shows each category's limit, spent, left and progress bar (FR-21 colouring). It is followed by rows for Variable total, Fixed commitments, and **Overall**. This mirrors the Excel Summary sheet.
- **FR-24 Result line:** **Saved X** (green) or **Overspent X** (red), where `X = total budget − (variable spent + fixed total)`. That equals variable limits − variable spent. For the current (or a future) month it reads **Balance: X**, signed and coloured by sign. Once the month has ended it reads **Saved: X** or **Overspent: X**. *(Amended 2026-12-03: "Balance" replaces "Left so far".)*
- **FR-25 Compared with last month:** the total change in spending (amount, and ▲ or ▼), plus the change for each category that exists in both months. If there is no previous month, this section is hidden.

### 6.6 Year view

- **FR-26** A year view lists the 12 months, each with its result (FR-24) in green or red. Months not yet created show "—".
- **FR-27** It shows the **year total saved or overspent** (the sum of the months' results) as the heading, reading just **Saved X** or **Overspent X** under the year. *(Amended 2026-12-03: no "Year total:" prefix.)*
- **FR-28** Tapping a month opens that month.

### 6.7 Excel, backup & restore

- **FR-29 Import the existing workbook** (file picker → Files/iCloud Drive). It reads the layout of `Budget-2026-Nov.xlsx`:
  - **Budget** sheet: the variable rows between "Variable Expenses" and the total row, and the fixed rows under "Fixed Expenses". Total rows are skipped.
  - **Expenses** sheet: category, amount and note.
  - Names are trimmed (the sheet has `'Credit Card installments '` with a trailing space).
  - Amount cells holding formulas use the cell's computed value, and the formula text (without `=`) is kept as `amountExpr`.
  - Rows with no date get the **1st of the month**.
  - The target month comes from the filename (`Budget-YYYY-Mon.xlsx`) or a month picker.
  - If the month already has data, ask whether to **replace** it before importing.
- **FR-30 Export a month to .xlsx** with three sheets matching the original:
  - **Budget:** category and limit, in variable and fixed sections with totals.
  - **Expenses:** Date, Category, Amount, Description.
  - **Summary:** Category, Limit, Expenses, Remaining, with totals. Real values are fine; live Excel formulas are optional.
  - File name: `Budget-YYYY-Mon.xlsx`.
- **FR-31 Backup:** one `.json` file containing all data plus `schemaVersion`. It is shared through the iOS share sheet (Web Share API with files, falling back to a download) so it can be saved to iCloud Drive or Files.
- **FR-32 Restore** from a backup file. It **replaces all data** after a clear confirmation, and rejects files with an unknown or newer `schemaVersion`.
- **FR-33 Backup reminder:** if the last backup was more than 30 days ago (or never), Home shows a small dismissible banner.

### 6.8 First launch

- **FR-34** The first-launch screen offers:
  1. **Import my Excel file** (FR-29), the recommended option, or
  2. **Start with default categories** (§9).

  It also explains in one line that the app should be added to the Home Screen.

### 6.9 Add expenses from a bill (added 2026-12-03)

The owner shops at Keells and receives an e-bill by email. Instead of adding each category by hand, they screenshot the e-bill and the app turns it into expenses.

- **FR-35 Entry point.** The *Pick a category* sheet (FR-14 step 1) has an **Add from a bill** button above the tiles. It opens the iPhone photo picker (`<input type="file" accept="image/*" multiple>`). The owner picks one screenshot, or several screenshots of one long bill.
- **FR-36 Reading happens on the phone.** The image never leaves the device.
  - It is prepared first: converted to dark text on a light background when the bill is dark, enlarged about 2×, contrast raised, and large bright panels (such as the Nexus points card beside the bill) blanked out.
  - Text recognition then runs in a background worker, with a progress indicator and **Cancel**.
  - The first use downloads the reading engine and English data (about 8 MB) once, from the app's own site. After that it works offline.
- **FR-37 What is read.**
  - Each item line: number, product code when legible, description, quantity and amount. A description that wraps onto a second line ("… MILK PKT" / "900ML") is joined.
  - The bill date, bill number, store, **Total Gross**, **Total Net**, and the discount lines: item discounts, which name their item number, and bill-wide discounts.
  - With several screenshots, items are merged by item number and overlaps are dropped. The totals come from whichever screenshot shows them.
- **FR-38 Categorising.** Each item gets a day-to-day category from the bill's month: a learned rule first (FR-41), otherwise the built-in keyword list (§9.1). An item with no match, or whose category isn't in that month, is marked **Pick a category**. Every item must have one before saving.
- **FR-39 Review screen.** Before anything is saved, the owner sees:
  - every item with its amount and a category picker; any row can be edited, deleted or added;
  - the discounts;
  - the bill date, which can be changed;
  - the total each category will receive after discounts;
  - a **totals check**: "Items add up to the bill total ✓", or "Items add up to 1,510.00 but the bill says 1,910.00. Check the amounts or add a missing item." Saving with a mismatch needs one extra confirmation.
- **FR-40 Saving.**
  - One expense is saved **per category**, dated with the bill date, so it lands in that month (FR-17).
  - Amounts are split as in §7.1, so they add up to what was actually paid (Total Net).
  - Each note lists that category's items, e.g. "Keells 14 Nov: Chicken, Fish" (after about 120 characters: "+ 3 more").
  - Each expense gets the bill's `billRef`.
  - One toast reads "Saved 5 expenses from your Keells bill". Its **Undo** removes all of them.
- **FR-41 Learning.** When the owner changes an item's category on the review screen and saves, the app remembers it: by product code when one was read, otherwise by the normalised description. The next bill uses that choice. **Manage** lists the learned rules under **Bill item rules** (item → category) and lets the owner **Forget** one. Rules are included in backup and restore.
- **FR-42 Same bill twice.** If an expense already carries this bill's `billRef`, the review screen warns "This bill was already added on 14 Nov" and offers **Add anyway** or **Cancel**.
- **FR-43 When reading fails.** If no item lines are found, the app says "Couldn't read the items in this image. Try a sharper screenshot of the whole bill." and offers to add the expense by hand. A partial read is caught by the totals check (FR-39).

## 7. Calculations (single source of truth)

All calculations live in a pure, unit-tested module.

```
variableLimit(m) = Σ limit of variable lines in m
variableSpent(m) = Σ amount of expenses in m
fixedTotal(m)    = Σ limit of fixed lines in m
totalBudget(m)   = variableLimit + fixedTotal
totalSpent(m)    = variableSpent + fixedTotal
result(m)        = totalBudget − totalSpent      // >0 saved, <0 overspent
categoryLeft     = limit − spent
categoryPct      = round(spent / limit × 100)   // limit 0 → special case FR-21
```

**Acceptance oracle:** the build is checked against a **made-up sample month** in the exact layout of `Budget-2026-Nov.xlsx`. The owner's real figures are never stored in the repository; on the owner's machine a local-only test also checks the real workbook against its own Summary sheet. Importing the sample into November 2026 must reproduce this Summary exactly:

| Category | Limit | Spent | Left |
|---|---:|---:|---:|
| Utilities | 12,000 | 5,240 | 6,760 |
| Fish/Meat/Eggs | 10,000 | 6,315 | 3,685 |
| Groceries | 30,000 | 8,460 | 21,540 |
| Vegetables | 6,000 | 4,730 | 1,270 |
| Fruits | 5,000 | 6,120 | −1,120 |
| Dairy Products | 5,000 | 5,380 | −380 |
| Transport | 25,000 | 31,650 | −6,650 |
| Credit Card installments | 50,000 | 41,200 | 8,800 |
| Clothes | 8,000 | 21,450 | −13,450 |
| Donation/Gift | 3,000 | 4,160 | −1,160 |
| Rent | 40,000 | 40,000 | 0 |
| Amma | 20,000 | 21,310 | −1,310 |
| Outing | 20,000 | 12,870 | 7,130 |
| Other | 10,000 | 10,590 | −590 |
| **Variable total** | **244,000** | **219,475** | **24,525** |
| **Fixed commitments** | **260,000** | **260,000** | **0** |
| **Overall → Saved** | **504,000** | **479,475** | **24,525** |

Every expense row is imported, all dated 2026-11-01.

### 7.1 Splitting a bill into category expenses

```
1. Item discounts (they name an item number) come off that item.
2. Bill-wide discounts are spread over all items in proportion to their amounts,
   so the items now add up to Total Net.
3. Add up per category, round each total to whole rupees, then adjust by the
   largest rounding remainders so the category totals equal Total Net rounded.
```

Example (a made-up bill, not the owner's):

| Item | Category | Bill amount | After item discount | After bill discount |
|---|---|---:|---:|---:|
| Chicken | Fish/Meat/Eggs | 1,200.00 | 1,200.00 | 1,080.00 |
| Tomatoes | Vegetables | 300.00 | 240.00 *(Nexus 20%: −60)* | 216.00 |
| Bread | Groceries | 400.00 | 400.00 | 360.00 |
| Polythene bag | Other | 10.00 | 10.00 | 9.00 |
| **Total** | | **1,910.00** (Gross) | **1,850.00** | **1,665.00** (Net, after −185 bill discount) |

The saved expenses are Fish/Meat/Eggs 1,080, Vegetables 216, Groceries 360 and Other 9, which add up to 1,665.

## 8. Screens & navigation

The bottom bar has **Month · Summary · + Add · Year · Manage**, with tab labels at 15pt. A ⋯ menu holds Import, Export, Backup and Restore.

```
 ┌ Month ──────────────────────────┐   ┌ Add expense: step 1 ────────┐
 │ ‹  December 2026  ›             │   │ Pick a category             │
 │ Budget left        118,600 🟢   │   │ ┌────────────┐┌────────────┐│
 │ ─────────────────────────────── │   │ │ Groceries  ││ Transport  ││
 │ Groceries ███████░░ 80%         │   │ │ 6,900 left ││ 1,200 over ││
 │            24,100 / 30,000      │   │ └────────────┘└────────────┘│
 │ Transport ██████████ 103% 🔴    │   │ ...                         │
 │            25,750 / 25,000      │   └─────────────────────────────┘
 │ ...                             │   ┌ step 2: Groceries ─ Change ─┐
 │ ▸ Fixed commitments  260,000    │   │            1500+250+380     │
 │ [ View expenses ]               │   │                  = 2,130    │
 │─────────────────────────────────│   │ [02 Dec]  [note (optional)] │
 │ Month Summary (+Add) Year Manage│   │ 7 8 9 ⌫ / 4 5 6 × / ...     │
 └─────────────────────────────────┘   │ [ Save ]                    │
                                       └─────────────────────────────┘

 ┌ Summary – November 2026 ────────┐   ┌ Year 2026 ──────────────────┐
 │ Saved: 24,525 🟢                │   │ Saved 24,525 🟢             │
 │ vs October  ▼ 4,200 less spent  │   │ Jan   —                     │
 │ Category  Limit  Spent  Left    │   │ ...                         │
 │ Clothes   8,000 21,450 -13,450🔴│   │ Nov   Saved: 24,525  🟢     │
 │ ...                             │   │ Dec   Balance: 118,600      │
 └─────────────────────────────────┘   └─────────────────────────────┘
```

Sketches show layout and intent only. The visual style is left to the builder (see §11).

## 9. Default data

> **Amended during planning:** to honour §10.3 (no personal figures in the hosted app), the bundled defaults hold these **names with limit 0**. The real limits arrive on the phone through the Excel import.

The default category list, used by "Start with default categories" and as the import's expected shape, comes from the November 2026 Budget sheet (names only; limits start at 0 and the real ones arrive through the Excel import):

- **Variable:** Utilities · Fish/Meat/Eggs · Groceries · Vegetables · Fruits · Dairy Products · Transport · Outing · Credit Card installments · Clothes · Donation/Gift · Rent · Amma · Other
- **Fixed:** Personal Loan · Lease · Housing Loan

### 9.1 Built-in item keywords (bill import, FR-38)

Matching is case-insensitive on whole words in the item description, and the first match in this order wins. Learned rules (FR-41) always come first.

| Category | Keywords |
|---|---|
| Fish/Meat/Eggs | chicken, mutton, beef, pork, lamb, fish, tuna, salmon, prawn, prawns, cuttlefish, squid, crab, egg, eggs, sausage, sausages, meatballs |
| Dairy Products | milk, yoghurt, yogurt, curd, cheese, butter, cream (not "cream cracker"), ghee |
| Fruits | mango, banana, papaya, pineapple, apple, orange, grapes, delum, pomegranate, avocado, watermelon, guava, lime, lemon, passion, rambutan, mangosteen, durian |
| Vegetables | leeks, tomato, tomatoes, pumpkin, beans, onion, onions, cucumber, gourd, kekiri, potato, potatoes, carrot, cabbage, brinjal, okra, bandakka, capsicum, chilli, garlic, ginger, mushroom, beetroot, radish, spinach, gotukola, kankun, drumstick, ash plantain |
| Groceries | rice, bread, flour, sugar, salt, dhal, dal, cracker, crackers, biscuit, biscuits, noodles, pasta, oil, tea, coffee, coconut, spices, curry powder, soya, sauce, jam, cereal, oats |
| Other | polythene, bag, bags |

Borderline defaults chosen by Claude (§12): coconut → Groceries; mushroom and onions → Vegetables; polythene bag → Other. The first correction the owner makes becomes a learned rule.

## 10. Technical design

### 10.1 Stack
- **Vite + React 18 + TypeScript**
- **vite-plugin-pwa** (Workbox) for the manifest, service worker and offline precache
- **Dexie** (IndexedDB) for storage, with versioned schema migrations
- **ExcelJS** for .xlsx import and export, loaded on demand so it doesn't slow the first load
- **Tesseract.js** (WebAssembly) for reading bill screenshots (§6.9). It is loaded only when the owner adds a bill. The engine and English data are served from the app's own origin, not a CDN, and cached by the service worker on first use rather than precached, so installing the app stays small.
- **Vitest** for unit tests of the calculations, the expression parser, the category-delete rules and the import
- No backend

### 10.2 iPhone PWA specifics
- `manifest.webmanifest`: `display: standalone`, app name, theme colour, 180×180 `apple-touch-icon`, and the `apple-mobile-web-app-capable` meta tag.
- Respect safe areas (`env(safe-area-inset-*)`) for the notch and home indicator. Use tap targets of at least 44pt.
- **Fit (amended 2026-12-03):** every screen is designed for the **iPhone 16 Pro (402×874pt)** and still works at 375pt wide. Nothing scrolls sideways, no fixed control covers content, the Summary table keeps each figure on one line (long category names wrap instead), and step 2 of Add shows the amount, keypad and **Save** without scrolling.
- Call `navigator.storage.persist()` on first launch and record the result.
- Safari can clear website storage. Installing to the Home Screen reduces the risk, and FR-31 to FR-33 cover the rest.
- The expression parser must be a small hand-written parser for `+ − ×` and digits. **No `eval`.**
- Files are shared with `navigator.share({ files })`, with an `<a download>` fallback.

### 10.3 Hosting & privacy
- The app is static files on free HTTPS hosting.
- **No personal data is bundled into the hosted app.** The owner's figures enter only through the Excel import on the phone. This keeps a public repository or site free of the owner's spending and loan amounts.
- The real workbook must **not** be committed to a public repo. Test fixtures should use a copy with changed numbers, or the repo should be private.
- **Bill screenshots are personal**: they show the owner's name, Nexus card number and payment method. They are read on the phone and never uploaded. Real screenshots are never committed. Committed tests use a synthetic bill image drawn in the Keells layout with made-up items, plus text fixtures for the parser; the owner's real screenshots go in a git-ignored `bills/` folder for a local-only check (like the real workbook).
- Hosting choice is in §12.

### 10.4 How it gets built and installed (outline)
1. Scaffold the Vite React-TS project, add the PWA plugin, Dexie, ExcelJS and Vitest.
2. Data layer: Dexie schema, month creation (FR-2), category rules (FR-5 to FR-10). Unit tests first.
3. Calculations module (§7) and expression parser (FR-15). Unit tests first.
4. Screens: Add expense → Month → Expense list → Summary → Year → Manage.
5. Excel import using the November oracle (§7) as the acceptance test; then export, backup, restore and the reminder.
6. PWA polish: icons, offline check, safe areas, Lighthouse PWA audit.
7. Deploy to static hosting. On the iPhone, open the URL in Safari → Share → **Add to Home Screen** → import `Budget-2026-Nov.xlsx`.

## 11. Left to the builder
- Visual style, colours (beyond the green/red rules), fonts and icons.
- Exact gestures and animations, and the "most-used first" ordering in the category picker.
- File and folder structure, component breakdown, state management (plain React state with Dexie live queries is enough).
- Whether the exported Summary sheet uses live formulas or plain values.

## 12. Calls made by Claude (owner please check)
1. New months copy the **previous month's** limits; a limit edit changes only the selected month.
2. Renaming a category shows the new name in past months too.
3. Mid-month delete: the category stays for the current month only if it already has expenses there.
4. The custom keypad replaces the iPhone keyboard for amounts, so `+` is available.
5. Imported November expenses are all dated 1 Nov 2026.
6. No income tracking; "saved" means budget minus spending.
7. Personal figures are loaded via import, not bundled into the app (privacy).
8. Hosting: **GitHub Pages from a public repo containing only code** (free and simple). If the owner wants the code private too, Cloudflare Pages or Netlify can host from a private repo for free.
9. Bills are read **on the phone** (Tesseract), not by a cloud AI: private, offline and free, at the cost of speed and of supporting screenshots only. *(Owner confirmed this approach on 2026-12-03.)*
10. A bill becomes **one expense per category**, not one per item, so the expense list stays short.
11. A bill-wide discount (e.g. "25% off on Fresh") is spread over **all** items in proportion, because the bill doesn't say which items it covered. Item discounts go to their own item.
12. Items the app can't categorise must be given a category before saving; they are never dropped into "Other" silently.
13. Borderline items default as in §9.1 (coconut → Groceries; mushroom and onions → Vegetables; polythene bag → Other).
