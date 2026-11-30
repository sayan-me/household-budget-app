# Navigation (Expo Router)

## File tree

```
app/
  _layout.tsx                 Root stack. Loads fonts, opens SQLite, checks session + household key.
                              No session → redirect to /(onboarding)/welcome.
                              Session but no household key → /(onboarding)/household.
  (onboarding)/
    _layout.tsx               Stack, no header, no tab bar.
    welcome.tsx               Setup › sign in (Apple / Google)
    household.tsx             Setup › create or join
    show-code.tsx             Setup › QR code for partner (creator)
    scan.tsx                  Setup › camera scanner (joiner)
    paired.tsx                Setup › paired, next steps
  (tabs)/
    _layout.tsx               Tabs: index, review, spending, funds
    index.tsx                 Home
    review.tsx                Review inbox
    spending.tsx              Spending (Mine | Ours)
    funds.tsx                 Funds + upcoming costs
  import/
    index.tsx                 Import › account list
    [accountId]/unlock.tsx    Import › password step (only for encrypted files)
    [accountId]/map.tsx       Import › column mapping (first file per account)
  savings.tsx                 presentation: 'modal' – Split this month's savings
  agenda.tsx                  presentation: 'fullScreenModal' – Guided Money Date
  upcoming/new.tsx            modal – add/edit an upcoming cost
  funds/[fundId].tsx          fund detail (history of allocations + withdrawals) – light, list only
  settings/
    index.tsx                 Settings
    accounts/new.tsx          add account or card
    loans/new.tsx             add loan
    passwords.tsx             saved statement passwords (list + clear)
    backup.tsx                export / restore private data
```

## Rules

- The tab bar is visible only on the four tab screens. Import, Savings, Agenda and Settings hide it.
- Back on a stack screen: chevron top-left (`ChevronLeft`). Modals (Savings) use a chevron too; the full-screen Agenda uses `X` and asks "Leave the Money Date? Your progress in this step is kept." only if step 4 has unsaved text.
- Each "Next: …" button on a finished screen **replaces** the current route (`router.replace`) so back from Savings doesn't return to a finished Review.
- Home's four steps link to: `/import`, `/(tabs)/review`, `/savings`, `/agenda`.
- Deep link from the monthly local notification: `moneydate://` opens Home.
- State is in SQLite + a small Zustand store for UI-only state (current review index, agenda step). Screens re-query on focus (`useFocusEffect`) so tab switches show fresh numbers.
