# Money Date progress

## M1 · Foundation — DONE

- Scaffolded Expo SDK 58 + React Native 0.88 + TypeScript strict + Expo Router + ESLint + Jest.
  - Added scripts: `npm test`, `npm run typecheck`, `npm run lint`, `npx expo start`.
  - Required Node 22.13+; installed via nvm.
- Created `src/theme/tokens.ts` copied from `docs/design/tokens.ts`.
- Built shared UI components in `src/components/index.tsx`:
  `Screen`, `Card`, `Row`, `Button`, `Chip`, `ScopePill`, `ScopeButton`, `SegmentedControl`, `Banner`, `MoneyText`, `WeightDots`, plus `Switch`.
- Implemented Expo Router route tree matching `docs/design/navigation.md`:
  - `(onboarding)`: welcome, household, show-code, scan, paired.
  - `(tabs)`: Home, Review, Spending, Funds with 4-tab bar and tab icons.
  - `import`, `savings`, `agenda`, `upcoming/new`, `funds/[fundId]`, `settings/*` placeholders.
- Set up `expo-sqlite` + Drizzle ORM:
  - Schema in `src/db/schema.ts` for `accounts`, `transactions`, `merchant_rules`, `categories`, `loans`.
  - Initial migration in `src/db/migrations/0000_initial.ts`.
  - Database bootstrap + category seed in `src/db/index.ts`.
- Implemented `src/domain/money.ts` with `formatINR` (Indian grouping, real minus sign, optional decimals/sign) and unit tests covering `logic.md` worked examples.

Verification:
- `npm test` — 7/7 passing.
- `npm run typecheck` — no errors.
- `npm run lint` — no errors.
- `npx expo-doctor` — 20/20 checks passed.

Next: M2 · Import.

## M2 · Import — DONE

- Format detection by extension + magic bytes; encryption detection for XLSX (OLE/CFB + `EncryptionInfo`) and PDF (`/Encrypt`).
- Header-row detection, preamble/asterisk/footer skipping, column guessing (`src/import/table.ts`).
- Parsers: PapaParse CSV, SheetJS XLS/XLSX, pdf.js text extraction + HDFC card row parser (rupee `C`, `+ C` credit, wrapped GST lines, cardholder/section noise filtering).
- Normalisation to ISO dates + integer paise, sha256 dedupe hash, `dedupeRows` with skip counts.
- Import list, unlock (SecureStore `stmtpw.<bankId>` saved passwords + bank hints), and column-mapping screens wired through a Zustand pending-import store; per-account/per-format mapping persisted in `accounts.column_mapping_json`.
- Add-account form so the flow is usable end to end.

Verification:
- `npm test` — 21/21 passing (CSV/XLS/XLSX fixture parity, all 13 PDF rows incl. wrapped GST + international, locked PDF `test1234`, dedupe twice = 0 new rows, cross-account no-dedupe).
- `npm run typecheck`, `npm run lint` — clean.

Next: M3 · Classify and review.

## M1/M2 independent-review fixes — DONE (4 Dec 2026)

An independent review (`m1-m2-review.md`) found M2 was not actually done. All 14 fix items are now implemented on branch `feature/m1-m2-foundation` in small commits:

1. **H1 data loss fixed**: dedupe hash now includes an occurrence index (nth identical row in the file) and card `hh:mm`; genuine duplicate payments in one file are both kept, re-import still adds 0.
2. **H2 Excel dates fixed**: real Excel date cells no longer end the table early; serials decode via `SSF.parse_date_code` (no timezone arithmetic). `npm run test:ist` runs the suite under `TZ=Asia/Kolkata`.
3. **H3 encrypted Excel**: now shows an honest "can't open yet, download CSV/unprotected Excel" message instead of a broken unlock. New synthetic fixture `hdfc_savings_sample_locked.xlsx` (`test1234`), incl. UTF-16LE `EncryptionInfo` detection.
4. **H4/M0 PDF**: pdf.js runs in a hidden `react-native-webview` with bundled assets and password support; `pdfExtract.native.ts` keeps pdf.js out of Hermes. Per-format spike table recorded in `docs/decisions.md`.
5. **H5 privacy**: picked statement cache copies are deleted in a `finally`; pending bytes/parsed tables are cleared after import or on returning to the list. Test asserts `deleteAsync`.
6. **H6 SheetJS**: upgraded to 0.20.3 from the official CDN; the high-severity audit advisory is gone.
7. Saved-passwords screen (Clear per bank / Clear all) and real Settings navigation.
8. Home steps link to `/import`, review, savings, agenda.
9. Import copy/states aligned with `screens.md` §3 (month title, ✓ Done, EMI sub-line, Reading…, per-bank hint label, two-line remember toggle, 5-attempt fallback, last-4 mismatch warning, Windows-1252 CSV fallback).
10. Unlock shows "wrong password" only for genuine `PasswordException`s; other errors surface as import failures.
11. Real `drizzle-kit` migrations applied with `useMigrations` before the router Stack renders (no more first-frame "no such table").
12. Exact fixture assertions (395 rows, 392 debits, 3 credits), db-layer re-import test, and component render tests (Button, ScopePill, SegmentedControl).
13. Cleanup: removed unused `expo-crypto`, tokens replace hard-coded colours/sizes, `.nvmrc` + `engines`, `importRows` runs in one transaction, fake Home shortfall banner removed, `expo install --fix` applied.

Verification: `npm test` 35/35, `npm run test:ist` 35/35, `npm run typecheck` and `npm run lint` clean.

Still open:
- On-device checks need a phone/emulator: the WebView PDF bridge (plain + locked PDF), and the general "app runs on iOS/Android simulators" check. No real statements have been tested; owner dry run remains.
- Encrypted Excel is intentionally unsupported (clear fallback message) until a decryption option is chosen.
- M3 (classify/review) has only `src/domain/merchantKey.ts` drafted; the rest is not started.

Next: M3 · Classify and review.

## Fix: "Couldn't open the local database" on iPhone (5 Dec 2026)

Phones that ran a build before the drizzle-kit switch already had the tables but no `__drizzle_migrations` rows, so migration 0000 re-ran and SQLite refused `CREATE TABLE accounts`. `adoptLegacySchema` now records 0000 as applied on such databases before `useMigrations` runs (5 unit tests). The error screen shows the underlying SQLite message. `DEFAULT false` was not the cause: expo-sqlite bundles SQLite 3.53.3. Verification: `npm test` 40/40, typecheck and lint clean. Still needs an on-device check on the phone that hit it.

## Review cards with real details + clearer column mapping (5 Dec 2026)

Owner asked to see date, vendor and more on Review cards, and a warning when those columns aren't mapped.
- `src/domain/narration.ts` (+ tests): payee, UPI note and channel from HDFC narrations (UPI incl. masked and dashed payees, ACH, SI, NEFT/RTGS/IMPS, FT, POS, card bill, RD, ATM, reversal, card-PDF city stripping).
- `src/domain/review.ts` (+ tests) and `src/db/review.ts`: queue split (₹200 batch / Needs you), short dates, commit/undo.
- `app/(tabs)/review.tsx`: placeholder replaced with the real screen (batch with list + ✕, Needs-you card with date · account · channel, note, hint, Show bank text, category chips, Mine/Ours/Ignore, Undo, done and empty states).
- `mappingProblems` in `src/import/table.ts` (+ tests) and the mapping screen show which column is missing.

Verification: `npm test` 73/73 and `npm run test:ist` green on Node 22.13.1 (`.nvmrc`; the system Node 18 fails the two PDF tests because pdf.js needs `Promise.withResolvers`), typecheck and lint clean. Not yet checked on a phone.
Still open in M3: classifier, merchant memory (Pre-filled section, rule writes), fund select, loans.

## Custom categories and free labels from Review (5 Dec 2026)

- "+ New" chip on category lists creates a category on the spot (`checkNewCategory`, `addCategory`).
- Free labels (e.g. "Goa trip"): `labels` + `transaction_labels` tables, migration `0001_labels`, multi-select chips with "+ New" on Needs-you cards and the batch; saved with the commit, cleared by Undo.
Verification: `npm test` 77/77 on Node 22.13.1, typecheck and lint clean. Not yet checked on a phone. Still open: showing/filtering labels on the Spending screen.

## Regression tests for this session's fixes (5 Dec 2026)

- `src/db/migrations.test.ts`: real SQLite (`node:sqlite`) + Drizzle's expo migrator over the real `.sql` files: fresh install, re-run no-op, tables match `schema.ts`, the pre-drizzle phone crash without the fix and recovery with `adoptLegacySchema` (data kept, 0001 applied), every migration registered in `migrations.js` and the journal.
- `src/db/migrationError.test.ts`: the database error screen shows SQLite's reason from `cause` (`describeMigrationError`, now used by `app/_layout.tsx`).
- `src/domain/review.test.ts`: `reviewStep` puts single spends before the batch.
- `__tests__/reviewScreen.test.tsx` (14): payee/amount/date/note on cards, raw bank text, cards before batch, exactly one Mine/Ours outside the scroll area, batch preview + "Show all", batch tag, Ignore/Undo, "+ New" category (incl. reuse and empty error), "+ New" label saved with the spend, choices reset per card, scroll-to-top per card, empty state.
- `__tests__/mapScreen.test.tsx` (5): missing Description/Date named and import blocked, fixing clears it, numeric-Description warning.
Mutation-checked: disabling `adoptLegacySchema`, unregistering migration 0001, dropping `scrollKey`, and swapping the review order each make tests fail.
New standing rule in AGENTS.md hard rule 10: every fix ships with a regression test.

## CI (6 Dec 2026)

`.github/workflows/ci.yml` runs on every pull request and every push to main: `npm ci`, typecheck, lint, Jest in UTC and in Asia/Kolkata, and `verify:pdf-reader` against both PDF fixtures (plain and locked). Node comes from `.nvmrc`, now 22.16.0 (the real-SQLite test helper needs `StatementSync#setReturnArrays`). Run `nvm install` once locally.

## M3 · Classify and review — DONE (6 Dec 2026, on-device check pending)

- `src/domain/classify.ts`: rule-based classifier with one test per rule: card bill (`IB BILLPAY`, `FUND TRF CC`, `CREDIT CARD PAYMENT` glued or not), own-account `FT`/NEFT/IMPS marked SELF, RD/FD instalments, loan payout (credit ≥ ₹10,000 with LOAN/DISB), refunds (REFUND/REVERSAL/`REV-`, any other card credit), fuel surcharge waiver (→ Fuel), income, EMI account, loan auto-debit (ACH/NACH/ECS/SI with a loan word or a loan's EMI amount), card EMI only with an `n/N` instalment ("EMI" prefix alone stays a spend), cash (ATM/NWD/CASH WDL), fees (IGST/CGST/SGST/DCC/markup/late or annual fee → Fees). `matchRefund` links a refund to its purchase (same account and merchant, amount ≤ original, ≤ 60 days) and a surcharge waiver to the fuel purchase within 3 days.
- `src/domain/merchantKey.ts`: UPI → VPA; masked VPA → payee + VPA domain; masked account → `acct ••1234`; NEFT/IMPS/ACH/SI/POS/FT → parsed payee; card → description minus refs, digits, glued city. `REV-UPI` keys like the payment it reverses.
- `importRows` classifies every row and links refunds; `reclassifyUnreviewed` re-sorts rows nobody has reviewed (EMI switch, new loan). Reviewed rows are never touched.
- Review: Pre-filled from last time (Accept all, tap a pill to flip Mine ↔ Ours) → Needs-you cards → small batch. Single-card choices upsert `merchant_rules`; the batch never does. Undo restores rows, pre-set categories and memory. Hint box copy from screens.md §4. "✓ {k} sorted for you" banner lists transfers, card bills, income, matched refunds, loan EMIs and loan payouts, with "Review it" to send a wrong guess back. Unmatched refunds come to review.
- Settings: Loans section + Add loan form; EMI-account switch offers "Re-sort this month's rows?".
- Tests: `src/db/testing/realDb.ts` runs Drizzle's expo driver on node:sqlite with every migration; persist, merchant memory, sorted-for-you and loans run on real SQL with the synthetic fixtures. **Done when:** after reviewing August of the savings fixture, September is 126/126 pre-filled (needs ≥ 80%); mutation-checked (turning memory off fails 4 tests).

Verification: `npm test` 223/223, `npm run test:ist` 223/223, typecheck and lint clean.

Still open:
- Not yet checked on a phone (iPhone or Android), including the Android PDF bridge from M0.
- "Paid from a fund?" select on cards: funds don't exist until M5.
- Loan payout confirmation (Confirm / It's not a loan): payouts are sorted with a "won't count as income" line and "Review it" instead; a real confirm card can come with Savings (M5), where it matters.
- Transfers to/from the partner and same-amount-between-own-accounts matching (mvp-spec) need partner identifiers from M4.
- Small-payment limit is fixed at ₹200 (Settings editor later).

Next: M4 · Household sync.

## M4 · Household sync — DONE with a mock server (6 Dec 2026; real Supabase and sign-in need the owner)

- `src/sync/crypto.ts`: household key (32 random bytes), `seal`/`open` with tweetnacl secretbox, fresh nonce per item.
- `src/sync/code.ts`: `moneydate:v1:<household_id>:<base64url key>`; anything else → "That isn't a Money Date code."
- `src/sync/payload.ts`: builds sync items. **Mine can't be serialised**: `oursTxnItem`/`oursLoanItem` throw `MineDataError` for anything not Ours; `payload.test.ts` is the hard-rule test. Raw bank text never leaves the phone.
- `src/sync/engine.ts` + `localStore.ts`: push (outbox → encrypt → server), pull (cursor → decrypt → `shared_cache`, last write wins), tombstones, one-allocation-per-month check. `engine.test.ts`: two phones on real SQLite through `MemoryServer`.
- `src/sync/runtime.ts`: starts on launch and after pairing; push on change (debounced), pull on foreground + Realtime/poll.
- `supabase/migrations/20261206120000_household_sync.sql`: `households`, `members`, `shared_items` (ciphertext only), RLS member-only, no deletes, `join_household` RPC (max 2), Realtime publication. `scripts/test-rls.sh`: 11 policy tests on a throwaway Postgres, mutation-checked; runs in CI.
- Screens: Set up your household, Show this to your partner (220 pt QR + code text, moves on when the partner joins), Scan (camera on phones, paste fallback, spec error copy), You're paired, Settings household row ("✓ Synced n min ago", "Show household code again").
- Browser test (two separate browser profiles + `scripts/sync-mock-server.mjs`): pair by code, bad code rejected, both reach "You're paired", phone A tags 15 Kirana spends Ours and flips one to Mine, phone B shows "15 Ours spends from Partner"; the server holds 15 rows of ciphertext and no payee, category or bank text.

Verification: `npm test` 253/253, typecheck and lint clean, RLS 11/11.

Still open (needs the owner):
- Create the Supabase project, run the migration, turn on anonymous sign-ins, put `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env`.
- Apple and Google sign-in (developer accounts, provider setup in Supabase, two more dependencies).
- Approve `expo-camera`, `expo-crypto`, `qrcode-generator`.
- Two real phones paired (camera scan, SecureStore, Realtime).
- "Reinstall / new phone" path (member without key → scan) needs real sign-in to know you're a member.

## M5 · Spending, funds, savings — DONE (6 Dec 2026, phones not checked)

- Pure logic with the logic.md worked examples as tests: `src/domain/savings.ts` (§2 contribution ₹2,840 + ₹19,610 = ₹22,450; §3 split of ₹22,450 across 11 funds with Doctor capped, rounding remainder to Vacation), `src/domain/settle.ts` (§6: 50/50 ₹23,780, 60/40 ₹16,350, 70/30 ₹8,920), `src/domain/funds.ts` (§4 balance, overdrawn, guilt-free privacy), `src/domain/fundSheet.ts`, `src/domain/spending.ts`, `src/domain/months.ts`.
- Data: `household_items` (funds, allocations, top-ups, settings) synced both ways; `transactions.fund_key`; `src/db/month.ts` (monthly totals with refunds netted, contribution inputs), `src/db/funds.ts` (balances incl. partner's Ours withdrawals), `src/db/spending.ts`, `src/db/savings.ts`.
- Screens: Spending (Mine | Ours, month picker, guilt-free card, waiting banner, who paid, categories, loans, paid from funds, settle footer), Funds (balances, Private, Overdrawn, empty state), Add a fund, fund detail (history, edit, archive), Import funds from sheet, Savings (suggested / overridden / blank / partner-missing, breakdown, split, confirm, undo, already-confirmed, partner-confirmed-first), Settings › Who pays what, Review › "Paid from a fund?".
- Browser test (two "phones" + mock server): sheet import of 9 funds, each phone adds its own guilt-free fund, review with funds, Savings shows the §3 worked example exactly for ₹22,450, confirm; phone B sees the same balances, "Private" for A's guilt-free fund, the confirmed split, A's Ours spends and contribution. Server held only ciphertext. Found and fixed two bugs with regression tests: B opened Savings/Spending on the wrong month (`householdMonths`), and guilt-free funds said "· You" on both phones (`fundDisplayName`).

Verification: `npm test` 317/317, typecheck and lint clean.

Still open:
- Phones not checked.
- Partner doesn't see refunds netted into Ours totals yet.
- Fund detail "edit" can't change a fund's kind; delete is "Archive".
- Upcoming costs, shortfall and fixes: M6.

## M6 · Plan ahead and the ritual — DONE except the raise-weight question (6 Dec 2026, phones not checked)

- Pure logic with tests: `src/domain/projection.ts` (logic §5: months until due, monthly estimate from recent allocations, projected balance, shortfall, raise-weight effect, paid detection, yearly roll-over), `src/domain/plan.ts` (shortfall, fix and agenda copy), `src/domain/reminder.ts` (first/last Sunday or the 1st, at an hour), `src/domain/home.ts` (step subtitles).
- Data: upcoming costs, agenda notes and the reminder setting are shared household items; `src/db/upcoming.ts` (plan state, shortfalls, Raise weight / Add once with Undo, auto mark-as-paid), `src/db/agenda.ts`, `src/db/home.ts`. Real-SQLite tests: the §5 worked example is "₹6,000 short" on Funds, Home and Agenda, and Add once clears it.
- Screens: Funds (shortfall cards with both fixes and Undo, "Coming up", add/edit/delete a cost with seeded suggestions), Savings (extra top-ups shown and taken out before the split), Home (steps from the database, shortfall banner, household spend card, first-run, nothing-imported and all-done states, pair banner), Agenda (4 steps, progress, leave confirm, decision note, Done), Settings › Money Date reminder (local notifications, the next 12 scheduled).

- Browser test (two "phones" + mock server): Home first run, nothing imported, imported; add car insurance ₹24,000 due 03/2027 on Vehicle maintenance → Funds and Home show the shortfall; Agenda 4 steps with "· low", decision saved, Done; Raise weight → Covered, Undo; Add once → Covered and Home banner gone; phone B sees the cost, the top-up and "Edited by Partner". Found and fixed one bug with a regression test: after Raise weight the shortfall card kept the old number (allocations now record the weights they were split with, so projections follow a weight change).

Verification: `npm test` 355/355, typecheck and lint clean (3 old warnings).

Still open:
- ~~Spec question~~ Answered 7 Dec 2026: keep "Still ₹x short" after Raise weight; logic §5 and the M6 "Done when" updated.
- Notifications not tested on a phone.

## Follow-ups (7 Dec 2026)

- **Add money to one fund:** fund detail › "Add money" puts an amount straight into a shared fund, not split by weight. It is a top-up counted in the next split still to be made (Savings takes it off the top and says so). Fund detail lists "Added directly". Not offered on guilt-free funds (the amount would be shared). Fixed on the way: top-ups were dated next calendar month and could skip the split they belonged to.
- **Graphify review findings on PRs 3–7, all checked:** fixed with regression tests (incl. 2 more found on PR 8: a clash could drop the wrong month's unsent split; top-ups on a partner's private fund were visible): stale category after re-sorting, refunds imported before their purchase (2 findings, one cause), blank web screen when the database won't open, two phones splitting the same month (server-side unique slot, opaque to the server), unreadable sheet balances imported as ₹0, one spend paying two costs (fixed in PR 7). Not fixed in code: a replacement phone can't join a full household. Anonymous sign-in gives a new phone a new identity; Apple/Google sign-in (needs the owner) fixes it, since the same account rejoins as the same member.
