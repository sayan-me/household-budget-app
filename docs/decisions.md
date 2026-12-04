# Decisions

## M2 · Statement import

- **PDF text extraction**: `pdfjs-dist` (legacy build) extracts text lines with coordinates, and a pure parser (`src/import/pdf.ts`) rebuilds HDFC card rows. On device the pdf.js module is loaded lazily via dynamic import so CSV/Excel imports never pay for it. If Hermes compatibility issues show up on device, move extraction into the hidden WebView bridge (M0 spike) and keep the same line parser. Unit tests run pdf.js in plain Node through `scripts/extract-pdf-lines.mjs` because pdf.js is ESM-only and Jest runs CommonJS.
- **Dedupe hash input**: `sha256(accountId|date|amountPaise|direction|normalisedDescription)`. Direction is included so a debit and an identical-amount credit on the same day from the same description don't collide.
- **PDF column mapping**: the PDF parser emits a normalised 4-column table (Date, Description, Amount, Dr / Cr), so the same column-mapping screen and per-account/per-format saved mapping apply to PDFs too.
