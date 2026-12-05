# Decisions

## M2 · Statement import

- **PDF text extraction**: pdf.js runs inside a hidden `react-native-webview`. `scripts/build-pdf-reader.mjs` generates `assets/pdf-reader.html` as ONE self-contained file — pdf.js inlined as an ES module and the worker inlined as a classic script loaded from a Blob URL — because the Android/iOS export only reliably bundles the `.html` asset, not sibling `.mjs` files. `src/import/pdfExtract.native.ts` talks to that WebView; the default `src/import/pdfExtract.ts` is the Node path used by tooling. The pure row parser (`src/import/pdf.ts`) is shared by both. Unit tests run pdf.js in plain Node through `scripts/extract-pdf-lines.mjs` because pdf.js is ESM-only and Jest runs CommonJS. `scripts/verify-inline-pdf.mjs` executes the exact inlined module from the generated HTML against the fixtures. A 20 s timeout in `pdfWebView.tsx` rejects with "Couldn't read this PDF." instead of hanging.
- **Dedupe hash input**: `sha256(accountId|date|amountPaise|direction|time|normalisedDescription|occurrence)`. Direction is included so a debit and an identical-amount credit on the same day from the same description don't collide. `time` is the card PDF `hh:mm`. `occurrence` is the nth identical row within the file, so two genuine identical payments are both kept while re-importing the same file still adds 0 rows.
- **Encrypted Excel (.xls/.xlsx)**: SheetJS community build cannot decrypt modern Excel encryption. Encrypted Excel files show "This Excel file is password-protected and we can't open it yet. Download the CSV or unprotected Excel version from your bank app." instead of the unlock screen (owner-approved, 4 Dec 2026). Synthetic fixture: `hdfc_savings_sample_locked.xlsx` (`test1234`).
- **PDF column mapping**: the PDF parser emits a normalised 4-column table (Date, Description, Amount, Dr / Cr) plus a hidden Time column used for dedupe, so the same column-mapping screen and per-account/per-format saved mapping apply to PDFs too.
- **`js-sha256`**: synchronous sha256 that runs identically in Hermes and Node for dedupe hashes; `expo-crypto` is async and was removed as unused.
- **`base64-arraybuffer`**: converts statement bytes to/from base64 for file reads and the WebView bridge without relying on Node's `Buffer`.
- **SheetJS source**: `xlsx` is installed from the official SheetJS CDN (0.20.3) because the npm 0.18.5 release has known high-severity advisories (owner-approved, 4 Dec 2026).

## M0 · Spike results per format

| Format | Status | Notes |
|---|---|---|
| CSV | works | PapaParse; header/preamble/footer handling covered by fixture tests |
| XLS | works | SheetJS BIFF8; serial + text dates |
| XLSX | works | SheetJS; real date cells decoded with `SSF.parse_date_code` (no timezone shifts) |
| Encrypted XLS / XLSX | doesn't | SheetJS community build can't decrypt; app shows the CSV/unprotected-Excel fallback message |
| PDF | works with caveats | pdf.js inlined into the WebView HTML (`scripts/build-pdf-reader.mjs`). The exact inlined module was executed against `hdfc_card_sample.pdf` in Node and matches the baseline extraction 13/13 rows. On-device verification on iOS + Android still pending |
| Locked PDF | works with caveats | Same inlined module verified against `hdfc_card_sample_locked.pdf` with `test1234`; output identical to the plain fixture. On-device verification pending |

Remaining M0 device checks (needs a phone/emulator; none available in this environment): open `hdfc_card_sample.pdf` and `hdfc_card_sample_locked.pdf` through the WebView bridge on iOS and Android and confirm the reader posts `ready` (no hanging imports).
- **Adopt databases made by the pre-drizzle bootstrap (5 Dec 2026).** Builds before `bbd0d5f` created tables with a hand-written `CREATE TABLE IF NOT EXISTS` script and never wrote `__drizzle_migrations`, so the migrator re-ran 0000 and failed with "table `accounts` already exists". `src/db/adoptLegacySchema.ts` marks 0000 as applied when `accounts` exists but the journal is empty (same tables and columns), instead of making testers wipe their data. The DB error screen now shows Drizzle's `cause`, the real SQLite reason.
- **Review cards show what the bank text means (5 Dec 2026, owner request).** `src/domain/parseNarration` turns a narration into payee, the payer's own UPI note and a channel label ("UPI", "Auto-debit"). The UPI note ("veggies", "team lunch", "rent october") is the strongest Mine/Ours clue in a real statement, so the Needs-you card shows it as `Your note: “…”` (new copy, not in screens.md). App-filled notes (`REMARK`, `UPI`, `PAY TO …`, `VERIFIED PAYTM …`) are hidden. The raw narration stays one tap away ("Show bank text") because the parser will sometimes be wrong.
- **Review screen before merchant memory (5 Dec 2026).** Wired to real rows: small-payments batch (≤ ₹200, Look through them / ✕ to pull out) and one-at-a-time Needs-you cards with date, account, payee, amount, note. Not yet: the Pre-filled section, merchant-rule writes, the fund select and the classifier, so transfers, card bills and RD installments still appear and can be marked Ignore. Progress "{reviewed} of {total}" sits in the header subtitle because the right header slot is icon-sized.
- **Masked VPAs (5 Dec 2026).** A real HDFC statement masks many VPAs (`******…@YBL`, about 45% of UPI rows), so "merchant key = the VPA" will collide across payees. Build merchant memory on payee name + VPA domain when the VPA is masked.
- **Column-mapping warnings name the missing column (5 Dec 2026, owner request).** One line per missing Date / Description / amount column instead of a single generic line, plus non-blocking warnings for a role on two columns and a Description column that looks like numbers or is empty. See screens.md §3.
