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
