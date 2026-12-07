# Logic behind the screens

Pure functions only. Put them in `src/domain/` with no React or database imports, and unit-test each one with the worked examples below (they are the same numbers shown in the wireframes, so tests and designs stay in sync).

All money is stored and computed as **integer paise** (`amount_paise`). Convert to rupees only when formatting.

## 1. Formatting

```ts
formatINR(paise: number, opts?: { sign?: 'auto' | 'always' | 'never'; decimals?: 0 | 2 }): string
```
- Indian digit grouping: `₹1,20,000`, `₹2,24,801`. Use `Intl.NumberFormat('en-IN')`. Hermes on both platforms supports it; add a fallback that groups manually if `Intl` is missing.
- Default 0 decimals (round half up). Show 2 decimals only in the column-mapping preview, where the raw statement value is shown.
- Negative values: `−₹6,840` with a real minus sign (U+2212), not a hyphen.
- Dates: `28 Nov` in lists, `Sun, 7 Dec` for the reminder, `Mar` or `March` for upcoming costs. Use the device locale's calendar but always day-month order.

## 2. Net savings suggestion (Savings screen)

Each phone computes **its own** contribution for the month from local data:

```
contribution = Σ income credits
             − Σ Mine spends
             − Σ Ours spends paid from my accounts
             − Σ loan EMIs paid from my accounts
```
Excluded entirely: transfers (own accounts, partner, card bill payments), loan disbursements. Refunds are already netted into their original spend, so they are not added separately. Spends tagged "paid from fund X" still count as spends here (they reduce the month's surplus) and also reduce fund X's balance.

The phone shares only `{month, contribution_paise}` (encrypted). Household suggestion = sum of both contributions.

**Confidence rule:** if a partner has zero income credits detected for the month, their contribution is `null`. If any contribution is `null`, the input starts **blank** with the helper text "We couldn't find a salary credit this month. Enter the amount you saved." If the partner hasn't imported yet, use only the available contribution and show "Partner hasn't imported yet. This is your part only."

**Worked example (November, in rupees):**

| | Value |
|---|---|
| Your income | 1,20,000 |
| Your Mine spends | 14,230 |
| Ours spends you paid | 60,930 |
| Home loan EMI | 42,000 |
| **Your contribution** | **2,840** |
| Partner's contribution (total only) | 19,610 |
| **Suggested** | **22,450** |

A contribution can be negative (you spent more than you earned). Show it as negative in the breakdown; if the household total is ≤ 0, disable the confirm button and show "Nothing to add to funds this month."

## 3. Weighted split with target overflow (Savings screen)

```ts
splitSavings(amountPaise: number, funds: {id, weight: 1|2|3, monthlyTargetPaise?: number}[]):
  { fundId, sharePaise, capped: boolean }[]
```
1. `W = Σ weight`. `raw_i = amount × weight_i / W`.
2. **One overflow pass:** for each fund with a monthly target where `raw_i > target_i`, set `raw_i = target_i`, mark it capped, and add the excess to a pool. Re-split the pool across the **uncapped** funds by weight. (Do not loop. If a second fund crosses its target in the re-split, let it.)
3. **Rounding:** work in whole rupees for display: floor each share to the nearest 100 paise, then add the remainder to the fund with the highest weight (first one in sort order on ties) so the shares add up exactly to the amount.
4. Archived funds are excluded. A fund with weight 0 doesn't exist (weights are 1–3).

**Worked example: ₹22,450 across 11 funds (W = 17), Doctor has a ₹2,500 target:**

| Fund | Weight | Share |
|---|---|---|
| Vacation | 3 | ₹3,990 (gets the rounding remainder) |
| Vehicle maintenance | 2 | ₹2,660 |
| Doctor | 2 | ₹2,500 (capped) |
| Parents | 2 | ₹2,660 |
| Home-town travel | 2 | ₹2,660 |
| Electronics | 1 | ₹1,330 |
| Furniture | 1 | ₹1,330 |
| Apparel | 1 | ₹1,330 |
| Guilt-free money · You | 1 | ₹1,330 |
| Guilt-free money · Partner | 1 | ₹1,330 |
| Misc | 1 | ₹1,330 |
| **Total** | 17 | **₹22,450** |

Confirming writes one `allocation` record `{month, amount, shares[], created_by}`. "Undo" deletes that record (allowed until the next month's allocation exists).

## 4. Fund balance

```
balance = opening_balance + Σ allocations + Σ extra top-ups − Σ withdrawals
```
Withdrawals = transactions with `fund_id = this fund` (net of matched refunds). A balance can go negative; show it in `warn` colour with "Overdrawn".

**Guilt-free funds:** the owner sees the balance; the partner sees only the monthly allocation (it is part of the shared allocation record) and the word "Private" instead of the balance. Withdrawals from guilt-free funds are Mine rows and never sync.

## 5. Upcoming-cost projection and shortfall (Funds, Home, Agenda)

For each unpaid upcoming cost linked to a fund:
```
months_until_due = whole months from the current month to the due month (Dec→Mar = 3)
monthly_estimate = average of the last 3 allocations to that fund
                   (fewer than 3 → average what exists; none → weight share of the last net savings)
projected = balance + monthly_estimate × months_until_due − Σ(earlier unpaid costs on the same fund)
shortfall = max(0, cost − projected)
```
Show costs due in the next 6 months on Funds, the next 60 days in the Agenda, and the single largest shortfall on Home.

**Worked example:** Vehicle maintenance balance ₹10,080, last three allocations average ₹2,640, car insurance ₹24,000 due in March, now is December → projected = 10,080 + 2,640 × 3 = ₹18,000 → **₹6,000 short**.

Two fixes, never automatic:
- **Raise weight** (only if weight < 3): set weight +1, recompute the projection with the new weight share; show "Covered by March" or the new smaller shortfall. Mention the cost to others: "Other funds get about ₹X less each month", where X = per-weight-point share before minus after.
  Worked example (owner-confirmed 7 Dec 2026): weight 2 → 3 of 17 → 18 makes the estimate 2,640 × (3/18) ÷ (2/17) = ₹3,740 a month → projected 10,080 + 3,740 × 3 = ₹21,300 → **still ₹2,700 short**. Raising a weight doesn't always clear a shortfall; the app says so ("Still ₹2,700 short by March") instead of hiding it.
- **Add ₹N once**: creates an `extra_topup` of exactly the shortfall on that fund, counted in the next allocation.

**Mark as paid:** when a transaction tagged to the linked fund is within ±10% of the cost amount and dated in the due month ±1, mark the cost paid; yearly costs roll forward 12 months.

## 6. Who paid what and the optional agreed split (Spending, Settings)

```
you_paid = Σ Ours spends from your accounts this month; partner_paid likewise
total = you_paid + partner_paid
```
No settle-up by default. If an agreed split `r` (your share, e.g. 0.6) is set:
```
diff = you_paid − total × r
diff > 0 → "Partner owes you ₹diff"; diff < 0 → "You owe Partner ₹|diff|"; |diff| < ₹100 → "You're square"
```
**Worked example:** total ₹74,300, you paid ₹60,930. 50/50 → Partner owes you ₹23,780. 60/40 → ₹16,350. 70/30 → ₹8,920.

## 7. Statement import pipeline (Import screen)

1. Pick a file (`expo-document-picker`, types csv/xls/xlsx/pdf).
2. **Detect encryption.** XLSX: encrypted files are OLE/CFB containers, not ZIPs (first bytes `D0 CF 11 E0`, containing an `EncryptionInfo` stream). PDF: trailer has an `/Encrypt` entry.
3. If encrypted: look up a saved password for this account's bank (`SecureStore` key `stmtpw.<bankId>`); try it silently; if it fails or none exists, show the password step.
4. Decrypt **in memory**. Never write the decrypted bytes to disk, the cache directory, or logs. Drop references as soon as rows are parsed.
5. Parse to a 2-D table. CSV → PapaParse. XLS/XLSX → SheetJS. PDF → text-layer table extraction (see spike note).
6. If the account has no saved column mapping, show the mapping step; else apply it.
7. Normalise rows → `{date, description, amount_paise, direction}`; compute `dedupe_hash = sha256(account_id|date|amount|normalised description)`; skip existing hashes; report "41 rows · 3 already imported, skipped".
8. Run the classifier; land everything in review.

> **Spike in week 1 (risk):** React Native has no built-in way to open password-protected files. Test, on real statements from both partners' banks: (a) `pdfjs-dist` running inside a hidden `react-native-webview`, which supports passwords and text extraction; (b) whether the SheetJS community build can open the banks' encrypted XLS/XLSX files (it may not support modern Excel encryption); (c) a native module as fallback. Decide before building the Import screen. CSV, XLS and XLSX are required for v1 and PDF is wanted (owner's request); if PDF proves unreliable in the spike, ship CSV/XLS/XLSX first and tell the owner before cutting PDF.
