# Design tokens and shared components

The look is quiet and paper-like: a warm off-white ground, white cards, near-black ink, and exactly two semantic accent colours (Ours blue, Mine orange). Everything else is neutral. Copy the values from [`tokens.ts`](tokens.ts); never hard-code a hex value in a screen.

## Colour

| Token | Hex | Use | Contrast note |
|---|---|---|---|
| `bg` | `#F5F4F0` | Screen background | |
| `surface` | `#FFFFFF` | Cards, inputs, tab bar | |
| `surfaceSunken` | `#F7F6F2` | Breakdown boxes inside cards, hint boxes | |
| `segmentTrack` | `#E9E7E1` | Track behind the Mine/Ours segmented control | |
| `ink` | `#1A1A18` | Body text, primary button fill, selected chips | 17:1 on white |
| `inkMuted` | `#5E5D58` | Secondary text, labels, inactive tabs | 6.6:1 on white, 6.0:1 on `bg` |
| `border` | `#E4E2DC` | Card borders | decorative |
| `borderStrong` | `#D6D3CB` | Input/secondary button/chip borders | |
| `divider` | `#EEEDE8` | Row separators inside cards | |
| `ours` | `#1D4ED8` | Ours text, Ours selected button fill, bars | 6.7:1 on white |
| `oursTint` | `#E8EEFD` | Ours pill/banner background | |
| `oursSoft` | `#93AEF0` | Partner's share in "who paid" bar | decorative |
| `oursInk` | `#1E3A8A` | Text on `oursTint` banners | |
| `mine` | `#9A3412` | Mine text, Mine selected fill, errors on inputs | 7.3:1 on white |
| `mineTint` | `#FBEDE6` | Mine pill/banner background | |
| `mineInk` | `#7C2D12` | Text on `mineTint` | |
| `good` | `#166534` | "Done", "Covered", positive deltas | 7.1:1 on white |
| `goodTint` | `#EEF6EF` / border `#C9E3CD` | "Sorted for you" and success banners | |
| `goodInk` | `#14532D` | Text on `goodTint` | |
| `warnTint` | `#FEF3C7` / border `#F3D27A` | Shortfall and "waiting for partner" banners | |
| `warnInk` | `#713F12` | Text on `warnTint` | |
| `warn` | `#92400E` | "Short" labels, warning icon | 7.0:1 on white |

Rules:
- **Ours is always blue, Mine is always orange**, everywhere (pills, buttons, toggles, banners). Always pair the colour with the word or the icon (people icon for Ours, padlock for Mine).
- There is no red in the app. Errors use `mine` orange with a text message.
- Dark mode is out of scope for v1. Keep every colour in tokens so it can be added later.

## Type

Font: **Inter** (load with `@expo-google-fonts/inter`, weights 400/500/600/700). Fallback: system.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `display` | 32 / 38 | 700 | Home month title ("November") |
| `title` | 24 / 30 | 700 | Tab screen titles |
| `titleSm` | 22 / 28 | 700 | Stack/modal screen titles; agenda "big" statements |
| `amountLg` | 28 / 34 | 700 | Hero totals (Spending, Savings input) |
| `amount` | 20–22 / 28 | 700 | Card amounts, merchant names on review card |
| `body` | 15–16 / 22 | 400–600 | Rows, buttons (16/600) |
| `small` | 13–14 / 18 | 400–600 | Secondary lines, banners |
| `caption` | 11–12 / 16 | 400–700 | Sub-labels under rows, tab labels |
| `overline` | 13 / 16, uppercase, letter-spacing 0.04em | 600–700 | Section headers ("TONIGHT'S PLAN", agenda step labels) |

Amounts always use tabular figures (`fontVariant: ['tabular-nums']`).

## Spacing, radius, elevation

- Spacing scale (px): 4, 6, 8, 10, 12, 14, 16, 20, 24, 28. Screen side padding **20**. Gap between cards **12**. Card padding **16** (or 4 vertical / 16 horizontal for list cards whose rows carry their own 12 px padding).
- Radius: cards **16**, buttons/inputs/banners **12**, small buttons/selects **10**, chips and pills **999** (fully round).
- Elevation: none, except the active review card (`shadow 0 6 20 rgba(0,0,0,0.06)`) and the selected segment in the segmented control (`0 1 3 rgba(0,0,0,0.12)`).
- Touch targets: minimum **44×44**. Primary buttons are **52** tall.

## Shared components

Build these first in `src/components/`. Each one maps to repeated markup in the wireframes.

| Component | Props | Notes |
|---|---|---|
| `Screen` | `title`, `subtitle?`, `back?: 'back' \| 'close'`, `right?: ReactNode`, `children`, `footer?` | Background `bg`, safe-area aware, scrollable body with 20 px side padding, optional sticky footer (agenda Back/Next). |
| `Card` | `variant: 'default' \| 'list' \| 'good' \| 'warn' \| 'ours' \| 'mine'`, `onPress?` | `list` = 4/16 padding for row lists. Pressable cards show a chevron or are fully tappable (Home). |
| `Row` | `title`, `subtitle?`, `right?`, `left?`, `onPress?`, `divider = true` | 12 px vertical padding, `divider` bottom border except last. |
| `Button` | `variant: 'primary' \| 'secondary' \| 'link' \| 'dangerLink'`, `label`, `icon?`, `onPress`, `disabled?` | Primary: `ink` fill, white text, 52 tall, full width. Secondary: white with `borderStrong`. Link: `ours` text, 44 min height. |
| `ScopeButton` | `scope: 'mine' \| 'ours'`, `suggested: boolean`, `onPress` | Review card. Suggested = filled with scope colour; otherwise outlined. Icon + label. |
| `ScopePill` | `scope: 'mine' \| 'ours' \| 'ignore'`, `onPress?` | Tint background + scope colour text. Pressable in review list to flip Mine↔Ours. |
| `Chip` | `label`, `selected`, `onPress` | Category picker. Selected = `ink` fill, white text. 36 tall, but wrap row gap keeps a 44 hit slop. |
| `SegmentedControl` | `options: {value,label,icon}[]`, `value`, `onChange` | Mine/Ours toggle. Track `segmentTrack`, selected segment white with shadow and scope-coloured text. Each segment `accessibilityRole="button"` + `accessibilityState={{selected}}`. |
| `Banner` | `tone: 'good' \| 'warn' \| 'ours' \| 'mine' \| 'neutral'`, `icon?`, `title?`, `body`, `actions?` | Privacy note, waiting-for-partner, shortfall, sorted-for-you. |
| `ProgressBar` | `value 0..1`, `color`, `track` | 6–10 px tall, fully round. |
| `SplitBar` | `parts: {value, color}[]` | "You paid / Partner paid". |
| `WeightDots` | `weight: 1 \| 2 \| 3` | Renders ●, ●●, ●●●. `accessibilityLabel="Weight 2"`. |
| `MoneyText` | `paise: number`, `sign?: 'auto' \| 'always' \| 'never'`, `style` | Formats via `formatINR` (see logic.md). Tabular figures. |
| `StepList` | `steps: {n, title, subtitle, status: 'todo' \| 'current' \| 'done', onPress}[]` | Home "Tonight's plan". Current step's number circle is `ink`, others `divider`; done shows a check in `good`. |
| `Switch` | `value`, `onChange`, `label` | Use RN `Switch` with `trackColor={{true: ink}}`. |
| `TabBar` | via Expo Router `Tabs` | Four tabs: Home, Review, Spending, Funds. Active = `ink` + 600 weight, inactive = `inkMuted`. Labels 11 px. |

## Icons

Use `lucide-react-native` (stroke icons, 2 px). Mapping used in wireframes:
home → `Home`, review → `Inbox` (wireframe used a monitor shape), spending → two overlapping circles (`Circle`×2, or `Blend`), funds → `Briefcase`/`PiggyBank`, Mine → `Lock`, Ours → `Users`, back → `ChevronLeft`, close → `X`, row chevron → `ChevronRight`, warning → `TriangleAlert`, waiting → `Clock`, settings → `Settings`.

No emoji in UI. The ✓ and ● characters in the wireframes may stay as text glyphs or become icons.
