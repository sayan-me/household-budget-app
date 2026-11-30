# Money Date: design reference

This folder is the design source of truth for the v1 app. It is written so that a coding agent (Claude Code or similar) can build each screen without asking design questions. If something here conflicts with `docs/product/mvp-spec.md`, the MVP spec wins on **what** the app does and this folder wins on **how it looks and behaves**.

Working name: **Money Date** (not final).

## Files

| File | What it is | When to read it |
|---|---|---|
| [`screens.md`](screens.md) | Screen-by-screen spec: route, purpose, data, layout top to bottom, every state, interactions, exact copy, edge cases, acceptance criteria. | Before building any screen. |
| [`design-tokens.md`](design-tokens.md) | Colours, type scale, spacing, radii, shared components and their props. | Before building the first component. |
| [`tokens.ts`](tokens.ts) | The same tokens as a TypeScript module, ready to copy to `src/theme/tokens.ts`. | At scaffold time. |
| [`logic.md`](logic.md) | The maths and rules the screens display: savings suggestion, weighted split with target overflow and rounding, shortfall projection, settle-up, number formatting. Includes worked examples to use as unit-test fixtures. | Before writing any calculation. |
| [`navigation.md`](navigation.md) | Expo Router file tree, tab bar, modals, deep links, back behaviour. | At scaffold time. |
| [`wireframes/`](wireframes/) | Source of the clickable wireframes (`.dc.html` files + `canvas.json`). | To check a detail the docs don't cover. |

## Clickable wireframes

Live, clickable version (private to the owner until shared): https://claude.ai/artifact/GDFPGm9RZpQeP5a1vAK3Vc

Open it, press **Play** on the *Home* artboard, and tap through a full month. Every button in the wireframes works.

The `.dc.html` files in `wireframes/` are the same screens. They depend on the canvas runtime (`support.js`), so they won't render if opened directly in a browser. Read them as annotated HTML: the markup shows layout and copy, and the `<script>` block at the bottom of each file holds the sample data and the interaction logic.

## Screen map

```
Setup (once)                 Monthly loop (tabs)                      Supporting
─────────────                ─────────────────────                    ──────────
Welcome / sign in            Home ──► Import ──► Column mapping       Settings
  └► Create or join            │        (first file per account)        ├ Accounts + EMI flag
       ├► Show QR code         ├──► Review inbox                         ├ Loans
       └► Scan QR code         ├──► Savings split (modal)                ├ Agreed split ratio
            └► Paired ──►      ├──► Agenda (full-screen, 4 steps)        ├ Reminder day
               Settings        Spending (Mine | Ours)                    └ Backup / sheet import
                               Funds + upcoming costs
```

## Design principles (use these to settle anything not specified)

1. **Mine is private by construction.** Every screen that shows a Mine amount says so (lock icon + "Only on this phone"). Never render a partner's Mine rows, Mine totals, or guilt-free balance. Only their contribution total and their guilt-free *allocation* cross the wire.
2. **Suggest, never decide.** The app pre-fills (scope, category, fund, savings amount) and the user confirms. It never moves money between funds on its own.
3. **One clear next step.** Home always shows the four steps of the month in order; each finished screen ends with a single primary "Next: …" button.
4. **Mine and Ours are always colour-coded the same way**: Ours = blue, Mine = burnt orange. They differ in lightness as well as hue, and always come with a label or icon, never colour alone.
5. **Calm, not gamified.** No confetti, streaks or red badges. Shortfalls are amber, not red.
6. **Thumb-first.** Primary actions sit at the bottom of the scroll area. Touch targets are at least 44×44 pt.

## Open design decisions

| # | Question | Options in the wireframes | Recommendation |
|---|---|---|---|
| D1 | How should the review inbox work? | **1A** one card at a time (`ReviewCards`), **1B** a list with "Accept all" for remembered merchants (`ReviewList`). | **Decided: hybrid.** Small-payments batch first, then 1B's pre-filled list with Accept all, then 1A's one-at-a-time card for whatever's left. Real statements showed ~150 rows a month, mostly small one-off UPI payments, so batching is what keeps the Money Date under 20 minutes. See screens.md §4. |
| D2 | Where does the Mine/Ours toggle live? | A segmented control at the top of the Spending tab, defaulting to Ours. | Keep it on Spending only. Review already sets scope per row, Funds are always shared, so a global toggle would confuse more than help. |
| D3 | Is the savings number editable inline or behind an "Edit" button? | Inline input, pre-filled, with a "Use suggested" reset link. | Inline. Overriding is common in month 1 while the classifier is learning. |
