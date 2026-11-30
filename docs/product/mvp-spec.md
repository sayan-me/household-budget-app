# Money Date: MVP spec (personal-use v1)

> Build-relevant sections of the product spec. Pricing and validation plans are kept outside this public repo.
Version 1.1, 2026-11-30 (adds forecast, guided agenda, guilt-free money). Scope: built first for the owner's household (one iPhone, one Android phone); market launch later.

---

## 1. Persona & value proposition
**Persona:** an Indian dual-income couple who pay almost everything by UPI and credit card across several bank accounts and cards each, and who save for irregular costs (vehicle, doctor, travel, parents, electronics) in named funds. Today they keep this in a Google Sheet by hand. First user: the owner's household.

**Value proposition (1 sentence):** Once a month, a 15-minute guided Money Date: drop in your statements, swipe Mine or Ours, and see your weighted savings funds fill and whether they'll cover the costs coming up, while your personal spending never leaves your phone.

**Positioning vs Fold Spaces:** Fold looks back (aggregated, server-side). Money Date plans ahead (funds + upcoming costs) and keeps personal data on-device.

---

## 2. MVP feature list (Day 1 only)
### In
1. **Pairing**: one partner creates a household, the other joins by scanning a QR code. The QR carries the household encryption key.
2. **Accounts**: multiple bank accounts and credit cards per person. Any account can be flagged "EMI account".
3. **Statement import (CSV/XLS)** per account, with a one-time column-mapping screen (date, description, debit, credit, or a single amount column) that is remembered per account. Duplicate rows are skipped by hash.
4. **Auto-classification** of each imported row into: spend, income, transfer (own accounts, partner, card bill payment), refund, loan EMI, loan disbursement, ATM cash.
5. **Review (the "Money Date")**: a swipe queue of unreviewed spends. Each one gets Mine / Ours / Ignore, a category, and optionally "paid from fund X". Merchant memory pre-fills all three on later imports.
6. **Shared household view**: only Ours rows sync (end-to-end encrypted). Shows household spend by category and "you paid X, partner paid Y". No settle-up by default; optional agreed ratio (e.g. 60/40) in settings shows who owes whom.
7. **Funds**: name, weight (1-3), optional monthly target, balance. Shared between partners.
8. **Monthly allocation**: the app suggests the month's net savings (shown with its breakdown); the user can override it. On confirm, the amount is split across funds by weight. Fund withdrawals come from transactions tagged "paid from fund".
9. **Loans section**: each loan has a name, lender, EMI amount, Mine/Ours and an optional end date (shows months left). EMIs auto-match to their loan.
10. **Cash**: an ATM withdrawal counts as one cash spend in a chosen category. Optional quick-add for individual cash spends.
11. **Monthly reminder**: a local notification on a chosen day ("Money Date this Sunday").
12. **Import from the owner's sheet**: a one-off CSV import of the existing funds and their current balances.
13. **Upcoming costs forecast**: a list of known irregular costs (name, amount, due month, repeat yearly/once, linked fund), e.g. car insurance in March, Diwali in October, school fees, a parent's annual check-up. Seeded suggestions for common Indian items (festivals, insurance premiums, wedding season). The app projects each fund's balance to the due date and warns: "Vehicle fund will be Rs 6k short for insurance in 2 months."
14. **Guided Money Date agenda**: a 4-step, ~15-minute screen both partners go through together: (1) wins this month (funds topped up, spend vs last month), (2) fund status, (3) costs due in the next 60 days and any shortfalls, (4) one decision to make together (free-text note, saved to history).
15. **Guilt-free money**: each partner's pocket-money fund is presented as "Guilt-free money": its monthly allocation is visible to both, but every spend inside it is Mine (private) by default.

### Out (later)
Big-purchase check-in with partner (v2), SMS reading, Gmail, PDF statements, Account Aggregator, auto-computed fund weights, insights and pattern detection, investment tips, kids' features, admin approvals, payments/subscriptions, web app, more than 2 members, loan principal/interest split and outstanding balance.

---

## 3. User flows & edge cases
### Flow A: setup (once, about 10 min each)
1. Sign in (Apple / Google via Supabase Auth).
2. Partner 1 creates a household and shows a QR code; Partner 2 scans it and joins.
3. Each partner adds their accounts and cards and flags any EMI account.
4. One partner imports the existing funds (from the sheet CSV) or creates funds manually.

### Flow B: monthly Money Date (target under 20 min)
1. Each partner downloads last month's CSV/XLS from each bank and card and imports them in the app (column mapping on first import only).
2. The app classifies rows and pre-tags known merchants.
3. Each partner swipes their unreviewed spends: Mine / Ours / Ignore, plus category and fund. Mine stays local; Ours syncs.
4. Together: open the household view (spend by category, who paid what, fund withdrawals this month).
5. Confirm the suggested net savings (or override it). The app splits it across funds by weight and shows the new balances.
6. Run the guided agenda: wins, fund status, upcoming costs and shortfalls (adjust weights or add an extra top-up if needed), one shared decision.

### Edge cases (decided)
| Case | Rule |
|---|---|
| Card bill paid from a bank account | Classified as transfer; never counted as spend (the card's own rows are the spends). |
| Transfer between own accounts or to/from partner | Transfer; never spend or income. |
| Savings contribution (e.g. a partner's salary to savings) | Counts as that partner's contribution to Ours, not hidden as a transfer. |
| Refund | Matched to the original purchase (same merchant, amount ≤ original, within 60 days) and netted into the same category/fund. Unmatched refunds go to review. |
| Card EMI (incl. no-cost EMI) | Each monthly instalment counts as spend in its category; can be linked to a fund. |
| Home/personal/car loan EMI | Detected as recurring loan EMI (or any debit from the EMI account), shown as committed outflow and deducted before net savings. |
| Loan disbursement credit | Never counted as income or savings. |
| ATM withdrawal | One cash spend in a chosen category. |
| Same statement imported twice / overlapping dates | De-duplicate by hash of (account, date, amount, normalised description). |
| Net savings can't be computed confidently (no salary credit found) | Leave the field blank and ask for manual entry. |
| Partner hasn't imported yet this month | Household view shows "waiting for partner" and computes with what's available. |
| Partner edits or deletes an Ours row | Change syncs; the row shows "edited by X". No approval step. |
| Upcoming cost exceeds projected fund balance | Show the shortfall amount and two fixes: raise that fund's weight, or add a one-off top-up. Never auto-move money between funds. |
| Upcoming cost paid | When a transaction tagged to the linked fund matches the amount (within 10%) near the due month, mark it paid; yearly items roll to next year. |
| Phone lost / reinstall | Ours data restores from Supabase plus the household key (re-scan the partner's QR). Mine data is local only: offer a manual encrypted export/backup file. |

---

## 6. Technical architecture
- **App:** Expo (React Native, TypeScript, current SDK), Expo Router, one codebase for iOS and Android.
- **Local storage:** expo-sqlite with a typed query layer (Drizzle ORM). All Mine data, raw imports, merchant rules, mappings.
- **Secure storage:** expo-secure-store for the household key and session.
- **File import:** expo-document-picker; CSV via PapaParse; XLS/XLSX via SheetJS.
- **Backend:** one Supabase project (free tier): Auth (Apple, Google), Postgres, Realtime, Row Level Security.
- **Encryption:** Ours rows, funds and allocations encrypted on device with a symmetric household key (tweetnacl secretbox); Supabase stores only ciphertext plus non-sensitive metadata (ids, household_id, author_id, updated_at).
- **Notifications:** expo-notifications (local only).
- **Testing:** Jest unit tests; parser and classifier tested against fixture CSVs from synthetic files that mirror real bank layouts (fixtures/statements).
- **No AI, no custom server.**

### Data model
**Local (SQLite)**
- `accounts(id, owner, name, type[bank|card], is_emi_account, column_mapping_json)`
- `transactions(id, account_id, date, amount_paise, direction[debit|credit], description, merchant_key, kind[spend|income|transfer|refund|card_emi|loan_emi|loan_disbursement|cash], scope[mine|ours|ignore|null], category_id, fund_id, loan_id, linked_txn_id, dedupe_hash, reviewed_at)`
- `merchant_rules(merchant_key, scope, category_id, fund_id)`
- `categories(id, name)`
- `loans(id, name, lender, emi_amount_paise, scope, end_date)`

**Supabase (shared, encrypted payloads)**
- `households(id, created_by)`
- `members(household_id, user_id, display_name)`, with RLS: a user can read and write rows only for households they belong to.
- `shared_items(id, household_id, author_id, type[ours_txn|fund|allocation|loan|upcoming_cost|agenda_note|settings], ciphertext, nonce, updated_at, deleted)`

### Classification rules (v1, rule-based)
- Transfer: description matches own-account or partner identifiers (last 4 digits, UPI IDs, names set up in settings), card-payment keywords (e.g. "CC PAYMENT", "CREDIT CARD", card last 4), or the same amount out of one own account and into another within 2 days.
- Loan EMI: debit from the EMI account, or recurring same-amount monthly debit matching a loan in the Loans section, or NACH/ECS/"EMI" keywords.
- Card EMI: card rows containing "EMI" with instalment patterns.
- Refund: credit on a card or account with "REFUND"/"REVERSAL", or a merchant match to an earlier debit.
- Cash: "ATM"/"CASH WDL" debits.
- Loan disbursement: large credit with "LOAN"/"DISB" keywords; always asks for confirmation.
- Everything else: debit = spend, credit = income.

### Net savings suggestion (per partner, on device)
`contribution = income credits − (Mine spends + Ours spends paid by me + loan EMIs paid by me)`, excluding transfers, refunds already netted and loan disbursements. Each phone shares only its contribution total (encrypted). Household suggestion = sum of contributions. Shown with its breakdown; the user can override it.

### Upcoming costs forecast
For each upcoming cost: `projected_balance = current_balance + monthly_allocation_estimate × months_until_due − other upcoming costs on that fund due earlier`, where `monthly_allocation_estimate` = average of the last 3 allocations to that fund (or weight share of the last net savings). Shortfall = amount − projected_balance, if positive.

### Fund allocation
`fund_share_i = net_savings × weight_i / Σ weights`. If a fund has a monthly target and reaches it, the excess is re-split across the remaining funds (one pass). Balance = opening + Σ allocations + Σ extra top-ups − Σ withdrawals.

---

## 7. Build roadmap (ready for Claude Code, ~4 weeks)
Each step = one Claude Code session with tests passing before moving on. Forecast + agenda add ~3-4 days; Week 4 may spill into a 5th week.

**Week 1: foundation and import**
1. Scaffold the Expo + TypeScript + Expo Router app, with ESLint, Jest and a CI script. Screens stubbed: Accounts, Import, Review, Household, Funds, Loans, Settings.
2. SQLite schema + Drizzle migrations for the local tables; seed categories.
3. CSV/XLS import: file picker, parse, column-mapping screen saved per account, dedupe by hash. Tests with fixture files from 3+ Indian banks/cards.
4. Collect anonymised real statements from both partners' banks and add them as fixtures.

**Week 2: classification and review**
5. Rule-based classifier (transfer, card payment, refund, card EMI, loan EMI, cash, disbursement), with a unit test per rule using fixtures.
6. Merchant key normalisation (strip UPI refs, numbers, city names) + merchant rules memory.
7. Review swipe queue: Mine / Ours / Ignore, category picker, "paid from fund" picker, bulk accept of pre-filled rows.
8. Loans section and EMI-account flag; EMI matching.

**Week 3: household and funds**
9. Supabase project: Auth (Apple, Google), tables, RLS policies, with policy tests.
10. Pairing: create household, generate key, show QR; scan to join; store key in SecureStore.
11. Encrypted sync of Ours rows, funds, allocations, loans and settings (push on change, pull on open, Realtime subscription). Last-write-wins by updated_at.
12. Household view: spend by category, who paid what, optional ratio settle-up.
13. Funds: create/edit (name, weight, target), sheet CSV import for opening balances, balance calculation, withdrawals from tagged transactions.

**Week 4: monthly flow and polish**
14. Net savings suggestion with breakdown + override; weighted allocation with target overflow; allocation history.
15. Monthly reminder notification; "waiting for partner" state.
15a. Upcoming costs: CRUD, seeded Indian suggestions, projection and shortfall warnings, mark-as-paid matching. Unit tests for projection.
15b. Guided Money Date agenda screen (4 steps) + decision notes history; guilt-free money framing for pocket-money funds.
16. Local encrypted export/backup of Mine data; restore flow.
17. End-to-end dry run with last month's real statements from both partners; fix mismatches against the sheet.
18. Internal builds: TestFlight (iPhone) and Play internal testing (Android).

**Definition of done for v1:** both partners complete two real monthly Money Dates in the app, fund balances match the sheet within Rs 100, and neither partner's Mine transactions exist anywhere except their own phone.

---
