# Decisions

## M2 · Statement import

- **PDF text extraction**: `pdfjs-dist` (legacy build) extracts text lines with coordinates, and a pure parser (`src/import/pdf.ts`) rebuilds HDFC card rows. On device the pdf.js module is loaded lazily via dynamic import so CSV/Excel imports never pay for it. If Hermes compatibility issues show up on device, move extraction into the hidden WebView bridge (M0 spike) and keep the same line parser. Unit tests run pdf.js in plain Node through `scripts/extract-pdf-lines.mjs` because pdf.js is ESM-only and Jest runs CommonJS.
- **Dedupe hash input**: `sha256(accountId|date|amountPaise|direction|time|normalisedDescription|occurrence)`. Direction is included so a debit and an identical-amount credit on the same day from the same description don't collide. `time` is the card PDF `hh:mm`. `occurrence` is the nth identical row within the file, so two genuine identical payments are both kept while re-importing the same file still adds 0 rows.
- **Encrypted Excel (.xls/.xlsx)**: SheetJS community build cannot decrypt modern Excel encryption. Encrypted Excel files show "This Excel file is password-protected and we can't open it yet. Download the CSV or unprotected Excel version from your bank app." instead of the unlock screen (owner-approved, 4 Dec 2026). Synthetic fixture: `hdfc_savings_sample_locked.xlsx` (`test1234`).
- **PDF column mapping**: the PDF parser emits a normalised 4-column table (Date, Description, Amount, Dr / Cr), so the same column-mapping screen and per-account/per-format saved mapping apply to PDFs too.
