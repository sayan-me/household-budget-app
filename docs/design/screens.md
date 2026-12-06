# Screen specs

One section per screen, in build order. Each has the same headings:

- **Route / wireframe**: where it lives and which wireframe file shows it.
- **Job**: the one thing the screen is for.
- **Data**: what it reads and writes (tables from `docs/product/mvp-spec.md` §6).
- **Layout**: top to bottom. Components refer to `design-tokens.md`.
- **States**: every state the screen can be in, including empty and error.
- **Interactions**: what each control does.
- **Copy**: exact strings. Keep them; they were chosen deliberately (plain, warm, no jargon, "you" and "Partner").
- **Edge cases** and **Done when** (acceptance criteria, testable).

`Partner` in copy is replaced by the partner's display name from `members.display_name`. `{Month}` is the month being reviewed (the previous calendar month by default).

---

## 1. Setup: sign in, create or join, pair

**Route:** `(onboarding)/welcome`, `household`, `show-code`, `scan`, `paired` · **Wireframe:** `Setup.dc.html`

**Job:** get both partners signed in and sharing one household key in under 2 minutes.

**Data:** Supabase Auth session; `households`, `members`; household key generated on device (`nacl.randomBytes(32)`) and stored in `SecureStore` key `household.key`.

**Layout & states**

| View | Content |
|---|---|
| `welcome` | Spacer, title "Money Date" (`display`), body "Once a month, 15 minutes together. Swipe Mine or Ours, fill your savings funds, see what's coming.", muted "Your personal spending never leaves your phone.", spacer, primary **Continue with Apple** (iOS only; on Android hide it), secondary **Continue with Google**. |
| `household` | Title "Set up your household", muted "One of you creates it. The other joins by scanning a code.", two large choice cards: **Create a household** / "You'll show a QR code to your partner"; **Join my partner** / "Scan the code on their phone". |
| `show-code` | Title "Show this to your partner", muted "They open Money Date, tap “Join my partner” and scan.", white card with a 220 pt QR, `ours` banner with lock icon: "This code holds your household's secret key. Shared data is locked with it, so not even our server can read it. Only show it to your partner." The screen listens on Realtime for the second `members` row and moves to `paired` automatically. |
| `scan` | Title "Scan your partner's code", camera view (`expo-camera` barcode scanner) with a 220 pt rounded frame, muted "Camera access is only used to read this code." |
| `paired` | Title "You're paired", muted "Next, three quick things. You can do them later too.", numbered card: 1 **Add your accounts and cards.** Mark the one your loan EMIs come out of. 2 **Bring in your funds.** Import your sheet as CSV, or create funds by hand. 3 **Pick a Money Date day.** We'll remind you both. Primary **Add accounts** → Settings › add account. Secondary **Skip for now** → Home. |

**QR payload:** `moneydate:v1:<household_id>:<base64url key>`. Never log it.

**Edge cases**
- Camera permission denied → replace camera with "Allow camera access in Settings to scan the code." + button that opens system settings.
- Scanned QR isn't a Money Date code → toast "That isn't a Money Date code."
- Household already has 2 members → "This household already has two people." (v1 supports exactly 2.)
- Sign-in cancelled → stay on welcome, no error.
- Reinstall / new phone: after sign-in, if the user is already a member but has no key, show `scan` with title "Scan your partner's code to unlock your shared data".

**Done when:** two devices complete pairing; both hold the same key in SecureStore; the key never appears in Supabase or logs.

---

## 2. Home

**Route:** `(tabs)/index` · **Wireframe:** `Main.dc.html`

**Job:** show where this month's Money Date stands and the next step.

**Data:** counts from local `transactions` (unreviewed, auto-sorted), import status per account, partner's import status (shared flag), latest allocation, the largest current shortfall (logic §5), household Ours total and who-paid split.

**Layout**
1. Header: overline "Money Date" + settings gear (44 pt, → Settings) on one line; `display` "{Month}"; muted "Planned for {Sun, 7 Dec} · reminder on" (or "No reminder set" → links to Settings).
2. `StepList` card titled "Tonight's plan · about 15 min":
   1. **Import statements**: "You: {n} of {m} accounts · Partner: {not yet | done}" → `/import`
   2. **Review spends**: "{n} need you · {k} sorted automatically" → Review
   3. **Split this month's savings**: "Suggested ₹{x} across {f} funds" → `/savings`
   4. **Talk it through together**: "4 short steps, one decision" → `/agenda`
   The current step has an `ink` number circle; done steps show a `good` check and their subtitle becomes a result ("Done · 41 rows").
3. Shortfall banner (`warn`), only if any shortfall exists: "**{Fund} will be ₹{x} short**" / "{Cost} is due in {Month}. See fixes" → Funds.
4. Household spend card → Spending: overline "Household spend so far", `amountLg` total, `SplitBar` (you `ours`, partner `oursSoft`), "You paid {p}% · Partner paid {q}%".
5. Tab bar.

**States**
- **First run, no accounts:** StepList replaced by one card: "Add your bank accounts and cards to get started" + primary **Add accounts**.
- **Nothing imported this month:** step 1 current; steps 2–4 muted and not tappable.
- **All four done:** card "{Month}'s Money Date is done. Next one: {date}." Steps collapse into a single done row.
- **Partner not paired** (skipped in setup): banner "Pair with Partner to share Ours spending" → `show-code`.

**Done when:** each step's status reflects the database after returning from its screen (focus refresh).

---

## 3. Import statements (+ unlock, + column mapping)

**Route:** `/import`, `/import/[accountId]/unlock`, `/import/[accountId]/map` · **Wireframe:** `Import.dc.html` (tap **Add file** on the ICICI card; prototype password `1234`)

**Job:** get last month's rows from every account into the app with as few taps as possible.

**Data:** `accounts` (incl. `column_mapping_json`, `is_emi_account`, `bank_id`), `transactions` (insert), `SecureStore` `stmtpw.<bankId>`, partner import status (shared flag `{month, imported: boolean}` only).

**Layout: account list**
1. Header: back chevron, title "Import {Month}".
2. Muted "Download last month's statement from each bank app (CSV, Excel or PDF), then add it here."
3. Section "Your accounts", list card. Each row: name + last 4 (e.g. "HDFC Savings ••4521"), sub-line (statement period and row count, or "Not imported yet"), right side either `good` "✓ Done" or a small primary button **Add file**. EMI accounts show a tag "EMI account" and sub-line "All debits count as loan EMIs".
4. Dashed button "+ Add account or card".
5. Section "Partner", card: "Not started" / "Done" and muted "Partner imports on their own phone. You only see whether they're done."
6. When all your accounts are done: primary **Next: review {n} spends** → Review (replace).

**Supported formats (all three are v1)**

| Format | Parser | Can be password-protected? | Notes |
|---|---|---|---|
| CSV (`.csv`) | PapaParse | No | Detect delimiter (`,` `;` tab) and encoding (UTF-8, fall back to Windows-1252). Many banks put a few header lines above the table. |
| Excel (`.xls`, `.xlsx`) | SheetJS | Yes (some card statements) | Read the first sheet that contains a header row we recognise. Encrypted files go through the unlock step. |
| PDF (`.pdf`) | pdf.js text layer (see logic §7 spike) | Yes, usually (emailed statements) | Rebuild rows from text positions; always show the column-mapping step for the first PDF from an account, since PDF layouts vary most. |

Every format ends in the same 2-D table, so column mapping, dedupe and classification are format-agnostic. The saved column mapping is stored **per account and per format** (`column_mapping_json = {csv?: …, xlsx?: …, pdf?: …}`), because a bank's CSV and PDF have different columns.

**Layout: choose a file**
Tapping **Add file** opens the system document picker directly (`expo-document-picker` with `type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/pdf']`). The wireframe's "Choose a file" screen with three sample files only simulates the picker; it also shows the accepted-format chips "CSV · Excel .xls · Excel .xlsx · PDF", which the real screen shows on the account list as a muted line under the intro text. After picking: unlocked CSV/XLS(X) → mapping (first time) or straight to import; locked XLSX/PDF → unlock → mapping/import.

**Layout: unlock (only for encrypted files)**
1. Title "Unlock statement".
2. File row with lock icon: file name + "This file is password-protected".
3. Label "Statement password", password input (52 pt, 2 px `ink` border; `mine` border on error).
4. Error line (only after a wrong try): "That password didn't open the file. Check the hint below and try again."
5. Hint box (`surfaceSunken`): "**Hint for {Bank} {cards|accounts}:** {bank hint}" (from a static `bankHints.ts` table keyed by bank; fall back to "The email or app your statement came from usually says the password format.").
6. Checkbox row: "Remember for {Bank} {cards}" / "Kept in this phone's secure keychain. Clear it any time in Settings." Default **off**.
7. Primary **Unlock and read**.
8. Muted centred: "The file is opened on this phone only. We never upload it or keep an unlocked copy."
9. Tip: "**Tip:** most bank apps also let you download an Excel or CSV statement with no password. It's faster to import too."

**Layout: column mapping (first file per account only)**
1. Title "Match the columns".
2. `ours` banner: "First file from this {card|account}. Tell us which column is which. We'll remember it for next time."
3. Muted "{file name} · {n} rows found".
4. Preview card: one column per source column, header = the file's own header text, under it a select (Date / Description / Amount / Dr / Cr / Debit / Credit / Skip), then the first 3 data rows. Horizontally scrollable if > 4 columns.
5. Validation line: valid → `good` "✓ Looks right: {x} spends and {y} credits in the preview."; invalid → one `mine` line per missing column, naming it: "Pick the Date column. Each spend needs its date." / "Pick the Description column (often called Narration or Details). Without it you won’t see who was paid when you sort Mine and Ours." / "Pick an Amount and a Dr / Cr column, or separate Debit and Credit columns." Non-blocking `warn` banners: "{Role} is picked for {n} columns. Keep it on one."; "The Description column looks like numbers, not names. Pick the column with payee names (often called Narration)."; "The Description column is empty in the preview. Pick the column with payee names." (owner request, 5 Dec 2026)
6. Primary **Import {n} rows** (disabled while invalid).
7. Muted "Rows already imported are skipped automatically."

Pre-fill the selects by guessing from header names (`date|txn date|value date` → Date, `narration|description|details|particulars` → Description, `withdrawal|debit|dr amount` → Debit, `deposit|credit|cr amount` → Credit, `amount` → Amount, `dr/cr|type` → Dr / Cr). Also skip leading non-table rows (bank name, address) by finding the first row whose cells match the guessed headers.

**States:** account list (some done / all done / none), picking, parsing (spinner on the row: "Reading…"), unlock, unlock-wrong, mapping, result toast ("41 rows · 3 already imported, skipped"), parse error.

**Edge cases**
- Saved password stops working (bank changed format) → show unlock with error line already visible and the checkbox pre-ticked.
- Wrong password 5 times → add line "Still stuck? Download the Excel/CSV version from your bank app instead."
- File type unsupported → "We can read CSV, Excel and PDF statements." (drop PDF from this string if the spike drops PDF.)
- File belongs to a different account (last-4 in header doesn't match) → warn "This looks like a statement for ••{x}. Import it to {Account} anyway?"
- Zero new rows → "Nothing new in this file. All {n} rows were already imported."
- Statement period overlaps the previous one → dedupe handles it; no message beyond the skipped count.

**Done when:** an encrypted test file opens with the right password, the decrypted bytes never touch disk (verify no new files in cache dir), a saved password is reused silently next time, and Settings › Saved passwords › Clear removes it.

---

## 4. Review inbox (decided: hybrid)

**Route:** `(tabs)/review` · **Wireframes:** `ReviewCards.dc.html` (1A) and `ReviewList.dc.html` (1B). **Decided (owner, 30 Nov): the hybrid.** Three sections in this order: Small payments batch, Pre-filled list with Accept all (1B), then one-at-a-time cards for the rest (1A). The wireframe `ReviewList.dc.html` shows the first two sections; `ReviewCards.dc.html` shows the third.

**Job:** decide Mine / Ours / Ignore, a category and optionally a fund for every unreviewed spend, fast.

**Data:** `transactions where kind in (spend, card_emi, cash) and reviewed_at is null` for the selected month; `merchant_rules` for pre-fills; `categories`; funds (shared). Writes `scope`, `category_id`, `fund_id`, `reviewed_at` and upserts `merchant_rules`. Ours rows are queued for encrypted sync.

**Layout**
1. Header: title "Review spends"; right side progress "{reviewed} of {total}"; 6 px `ProgressBar` under it.
2. `good` banner (collapsible): "✓ {k} sorted for you, no action needed · see what". Expanded lists counts by kind: "{a} transfers between your own accounts", "{b} credit card bill payments (not spend)", "{c} income credits", "{d} refunds, netted against the original purchase", "{e} loan EMIs, matched to “{loan}”". Each line is tappable to a read-only list where any row can be re-classified (escape hatch for classifier mistakes).
3. **Small payments** (batch, shown first when it has rows). Real statements are ~95% UPI and ~60% of debits are ₹200 or less, most to QR codes with no merchant name (see `fixtures/statements/README.md`). Group every unreviewed debit **≤ the small-payment limit** (default ₹200, editable in Settings) that has *no* merchant memory into one card: "**{n} small payments under ₹200** · ₹{total}" / "Mostly UPI to shops and QR codes". Controls: scope buttons **Mine** / **Ours** (default Ours), one category select (default "Daily spends"), primary **Tag all {n}**, link "Look through them" (expands a plain list where any row can be pulled out with ✕ and goes to Needs you). Tagging the batch does **not** create merchant rules (one-off QR payees would pollute memory). After tagging → `good` "✓ {n} tagged as {Ours} · {Daily spends}" + Undo.
4. **Pre-filled from last time** (1B): section header + "tap a tag to flip it". List card; each row: merchant (600), sub-line "{date} · {category}{ · from {fund}}", amount, `ScopePill` (tap flips Mine↔Ours). Footer primary **Accept all {n}**; after accept → `good` "✓ Accepted. Tags can still be flipped."
5. **Needs you** (1A card, one at a time): card with merchant (`amount` size), "{date} · {account}", amount right-aligned; hint box (see copy); **Category** chips (wrap); **Paid from a fund?** select ("No, regular spend" + funds). Under the card: two `ScopeButton`s **Mine** / **Ours** (grid 2 columns, 52 pt), then a row: "← Undo" (left), muted "Mine stays on this phone · Ours is shared" (centre), "Ignore" (right).
6. Done state: card "All caught up", pills "{x} Ours · {y} Mine · {z} ignored", muted "Your choices are remembered per merchant, so next month most of these will be pre-filled.", primary **Next: split savings** → `/savings` (replace).

**Interactions**
- Tapping Mine/Ours/Ignore commits the current card with the selected category and fund and advances. Animate the card out (slide left for Mine, right for Ours, down for Ignore, 200 ms). **Swipe gestures** are an optional shortcut later; buttons are the primary input (accessible, discoverable).
- Choosing a fund auto-selects scope Ours unless the fund is a guilt-free fund, which forces **Mine**.
- The suggested scope button is filled in its colour; the other is outlined. If there's no memory, both are outlined.
- Undo returns to the previous card with its previous values (unlimited within the session).
- Each commit upserts `merchant_rules(merchant_key → scope, category, fund)`.
- Flipping a pill on a pre-filled row after accepting updates that row immediately.

**Copy (hint box)**
- Remembered: "Remembered from last time: {Ours|Mine} · {Category}{ · from {Fund}}" (tinted with the scope colour).
- New merchant: "New merchant, nothing remembered yet. Pick once and it sticks."
- UPI to a person: "Payment to a person. Could be a vendor or a friend."
- ATM: "Cash withdrawal. Pick what the cash was mostly for."
- Unmatched refund (credit): "Refund we couldn't match to a purchase. Which category should it reduce?" (buttons become **Mine** / **Ours** same as spends).
- Loan disbursement: "Looks like a loan payout. It won't count as income." with **Confirm** / **It's not a loan**.

**Edge cases**
- No unreviewed rows and nothing imported → empty state "Nothing to review yet. Import last month's statements first." + **Import** button.
- Merchant memory conflicts (same merchant was Mine once and Ours once) → use the most recent choice.
- Category missing when committing → commit with "Other"; never block.
- Partner edits an Ours row you created → row shows "Edited by Partner" in Spending; no review step.

**Done when:** with the synthetic fixtures for a second month, at least 80% of rows are either pre-filled or in the small-payments batch, so the "Needs you" cards are 20% or fewer (on real data that's roughly 25–30 cards a month); the merchant key for UPI rows is the VPA; Mine rows never appear in the sync queue (unit test on the sync filter); the done state's counts match the database.

---

## 5. Spending (Mine | Ours) ⭐ uncertain screen

**Route:** `(tabs)/spending` · **Wireframe:** `Spending.dc.html`

**Job:** see this month's spending, either your private view or the shared household view, without ever mixing them.

**Data:** Mine: local `transactions where scope='mine'`. Ours: synced Ours rows from both partners (decrypted), loans, fund withdrawals, partner's contribution total.

**Layout**
1. Header: title "Spending", month on the right (tap → month picker sheet, last 12 months).
2. `SegmentedControl` **Mine** (lock icon) | **Ours** (people icon). Default **Ours**. Remember the last choice per device.
3. **Mine view**
   - `mine` banner with lock: "Only on this phone. Partner never sees these rows, only your monthly savings total."
   - Card: overline "My spending", `amountLg` total, muted delta vs last month ("₹1,120 less than October").
   - Guilt-free card: "Guilt-free money" + "₹{available} available"; `ProgressBar` in `mine` on `mineTint`-ish track; "₹{spent} spent" / "₹{left} left"; muted "Partner sees how much goes in each month (₹{allocation} in {Month}). What you spend it on stays private."
   - Category list (same pattern as Ours, bars in `mine`). Tap a category → list of its Mine rows.
4. **Ours view**
   - Waiting banner (`warn`, clock icon) when partner hasn't imported: "Waiting for Partner to import {Month}. Totals will update when they do."
   - Card: overline "Household spending", `amountLg` total, `SplitBar`, "**You** paid ₹x" / "**Partner** paid ₹y", muted "Partner also put ₹{contribution} into savings this month. See contributions" → `/savings` (read-only if already confirmed).
   - Category card: rows of name + amount + 6 px bar (`ours`, width relative to the largest category).
   - "Committed every month" card: each loan "{name} · {n} months left" + EMI amount; muted "Not in spending above. Taken off before savings."
   - "Paid from funds" card: "{Fund} · {merchant}" + "−₹x" per withdrawal this month.
   - Footer muted: no ratio → "No split ratio set, so nobody owes anybody. You can set one (e.g. 60/40) in Settings."; ratio set → "With your 60/40 split, Partner owes you ₹16,350." (logic §6).

**Edge cases**
- Partner's contribution is negative → "Partner spent ₹x more than they earned this month." (no blame language).
- No Ours rows → "No shared spending yet this month."
- Offline → show cached Ours data with muted "Last synced {time}".

**Done when:** switching tabs never flashes the other view's numbers; Mine view renders with network off; no Mine total or row is ever in a sync payload (test).

---

## 6. Split this month's savings ⭐ uncertain screen

**Route:** `/savings` (modal) · **Wireframe:** `Savings.dc.html`

**Job:** agree on one savings number and see it split across funds before confirming.

**Data:** both contributions (logic §2), funds with weights/targets, writes an `allocation` record.

**Layout**
1. Header: back chevron, title "Split {Month}'s savings".
2. Input card: label "How much did we save this month?"; large input (₹ prefix, `amountLg`, numeric keypad, 2 px `ink` border, Indian grouping while typing); status line: `good` "Suggested from your statements" or `mine` "Your number (suggested ₹22,450)"; link "Use suggested ₹22,450" (only when overridden); link "How we got this number" (`aria-expanded`).
3. Breakdown (expandable, `surfaceSunken`): "You · worked out on your phone" with income, Mine spending, Ours spending you paid, each loan EMI, and **Your contribution**; "Partner · shared as a total only" with **Partner's contribution**; muted "Transfers between accounts, card bill payments, refunds and loan disbursements are left out."
4. Section "Split by weight" + muted legend "● = weight 1 to 3".
5. List card, one row per fund: `WeightDots`, fund name, optional caption ("Hit its ₹2,500 monthly target, extra shared out" / "Spends stay private" for guilt-free), share amount. Footer row "Total" + amount. Recomputes on every keystroke (debounce 150 ms).
6. Primary **Add ₹{total} to funds** (disabled when total ≤ 0).
7. Muted "Both of you see this. You can undo until the next Money Date."
8. Confirmed state: card "₹{total} added to {n} funds", muted "Partner will see the new balances next time they open the app.", primary **Next: talk it through** → `/agenda`, secondary **See fund balances** → Funds, link **Undo**.

**States:** suggested (default), overridden, blank (no confident suggestion, see logic §2), partner-missing (your part only), confirmed, already-confirmed-this-month (opens in confirmed state; editing means undo first).

**Edge cases**
- Both partners open Savings at once: the second to confirm gets "Partner already added ₹x for {Month}." and the confirmed state. (Check for an existing allocation for the month before insert; last-write-wins is not acceptable here.)
- Amount larger than the sum of contributions by > 50% → soft warning line "That's a lot more than we found in your statements. Double-check?" (no block).
- No funds exist → "Create a fund first" + link to Funds.

**Done when:** the worked example in logic §3 renders exactly; editing the amount updates all rows; confirm creates one allocation; undo removes it.

---

## 7. Funds + upcoming costs

**Route:** `(tabs)/funds` · **Wireframe:** `Funds.dc.html`

**Job:** see every fund's balance and whether known costs ahead are covered; fix shortfalls deliberately.

**Data:** funds, allocations, top-ups, withdrawals, `upcoming_cost` items (shared).

**Layout**
1. Header: title "Funds", right "₹{total} saved" (excludes partner's private guilt-free balance).
2. Shortfall card(s) (`warn`), one per shortfall, largest first: title "{Fund} will be ₹{x} short"; body "{Cost} (₹{amount}) is due in {Month}. At the current pace the fund reaches ₹{projected} by then."; two buttons **Raise weight to {w+1}** (hidden at weight 3) and **Add ₹{x} once**; caption "We never move money between funds on our own."
3. After a fix: `good` card "{Fund} weight is now 3" / "Covered by March. Other funds get about ₹70 less each month." or "₹6,000 extra top-up added" / "Counted in next month’s split. Car insurance is covered." + **Undo**.
4. Section "Coming up" (next 6 months): rows "{name}" / "{Mon} · {yearly|once} · {Fund}", amount, status `good` "Covered" or `warn` "Short".
5. Dashed button "+ Add a cost (Diwali, school fees, insurance…)" → `/upcoming/new` with seeded suggestions: Diwali, Holi, Raksha Bandhan, car insurance, two-wheeler insurance, health insurance premium, term insurance premium, school fees, parents' annual check-up, wedding season gifts, home-town trip, vehicle service.
6. Section "All funds": rows `WeightDots`, name, caption (target, recent withdrawal, privacy note), balance (or "Private" for the partner's guilt-free fund). Tap → fund detail (allocation and withdrawal history; edit name/weight/target).
7. Link row "Loans: {loan} ₹{emi}/month · {n} months left" → Settings › Loans.

**Edge cases:** no funds → empty state "Funds are where your savings go: Vacation, Doctor, Vehicle… Import them from your sheet or add one." + **Import from sheet** / **Add a fund**. Upcoming cost with no linked fund → shown but no projection ("Link a fund to see if it's covered"). Overdrawn fund → balance in `warn` + "Overdrawn".

**Done when:** the worked example in logic §5 shows "₹6,000 short"; both fixes update projection and Home's banner; nothing changes balances without a tap.

---

## 8. Guided Money Date agenda

**Route:** `/agenda` (full-screen modal) · **Wireframe:** `Agenda.dc.html`

**Job:** a 10-minute script the couple follows together, ending in one shared decision.

**Layout:** header row (close `X`, "Money Date · {Month}", "Step n of 4"), 4-segment progress (filled up to current). Body per step. Sticky footer: **Back** (secondary) + **Next** (primary; "Save and finish" on step 4).

| Step | Overline | Big line (`titleSm`) | Body |
|---|---|---|---|
| 1 | "1 · Wins this month" | "You saved ₹{x} together, ₹{d} more than {prev}." (or "less than", stated plainly) | Card: Funds topped up {n} of {m}; Household spending vs {prev} (`good` if lower); Paid from funds, not stress ₹{withdrawals}. Muted "Take a moment. Say one thing that went well." |
| 2 | "2 · Where the funds stand" | "₹{total} saved across {n} funds." | Top 5 funds by balance; any fund with a shortfall shows `warn` "· low". Link "See all funds". |
| 3 | "3 · Coming up in 60 days" | "{a} costs are covered. {b} later cost needs a plan." (adapt counts) | Rows with ✓ or "₹x short". Link "Fix the shortfall (raise weight or add a top-up)" → Funds. |
| 4 | "4 · One decision together" | "What's one thing you'll do differently in {next month}?" | Label "Saved to your shared history"; textarea (4 rows, placeholder "e.g. Book the January train tickets this week"); muted last month's decision: "Last month: “{text}”". |
| Done | | "{Month}'s Money Date is done." | Muted "Next one: {date}. We'll remind you both." Primary **Back home**. |

**Data:** writes `agenda_note {month, text, author}` (shared). Marks the month complete.

**Edge cases:** step 4 left empty → allowed; save "No decision this month". Partner opens the agenda on their phone at the same time → both see the same steps; the note is last-write-wins with "Edited by Partner".

---

## 9. Settings

**Route:** `/settings` · **Wireframe:** `Settings.dc.html`

**Sections and rows**
- **Household:** "Paired with Partner" + `good` "✓ Synced {n} min ago"; "Show household code again" / "for a new phone" → `show-code`.
- **My accounts and cards:** one row per account: name, sub-line "{Bank|Credit card} · column map saved", trailing "EMI account" `Switch`. "+ Add account or card".
- **Loans:** rows "{name}" / "{Ours|Mine} · ends {Mon YYYY} · {n} months left" + EMI. "+ Add loan".
- **Who pays what:** "Agreed split" switch (sub-line "Off: we only show who paid what"). On → chips "You 50 / 50", "You 60 / 40", "You 70 / 30" (+ "Custom" later), then "For {Month}: **Partner owes you ₹x**". Stored as a shared `settings` item.
- **Money Date reminder:** "First Sunday of the month, 8 PM" → picker (day-of-month rule + time). Schedules a local notification on both phones.
- **My data:** "Back up my private data" / "Saves an encrypted file. Mine rows exist only on this phone." → backup screen; "Saved statement passwords" / "{n} bank · kept in this phone's keychain" + `mine` **Clear**; "Import funds from my sheet (CSV)"; "Categories {n}".

**Done when:** EMI switch changes classification of future imports (and offers "Re-sort this month's rows?"); Clear removes all `stmtpw.*` keys.

---

## Not designed yet (build with the same components)

Add account / add loan / add upcoming cost forms, fund detail, month picker sheet, backup/restore, category editor, sheet CSV import mapping (reuse the column-mapping screen with fields Name / Weight / Target / Balance). Use `Screen` + `Card` + `Row` + inputs following the tokens. Keep every form to one screen with a single primary button at the bottom.
