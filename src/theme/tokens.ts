// Design tokens for Money Date v1. Copy to src/theme/tokens.ts.
// Source of truth: docs/design/design-tokens.md

export const colors = {
  bg: '#F5F4F0',
  surface: '#FFFFFF',
  surfaceSunken: '#F7F6F2',
  segmentTrack: '#E9E7E1',
  ink: '#1A1A18',
  inkMuted: '#5E5D58',
  border: '#E4E2DC',
  borderStrong: '#D6D3CB',
  divider: '#EEEDE8',
  scrim: 'rgba(26, 26, 24, 0.35)', // behind sheets (ink at 35%)

  ours: '#1D4ED8',
  oursTint: '#E8EEFD',
  oursSoft: '#93AEF0',
  oursInk: '#1E3A8A',

  mine: '#9A3412',
  mineTint: '#FBEDE6',
  mineInk: '#7C2D12',

  good: '#166534',
  goodTint: '#EEF6EF',
  goodBorder: '#C9E3CD',
  goodInk: '#14532D',

  warn: '#92400E',
  warnTint: '#FEF3C7',
  warnBorder: '#F3D27A',
  warnInk: '#713F12',
} as const;

export const scopeColors = {
  ours: { fg: colors.ours, tint: colors.oursTint, ink: colors.oursInk },
  mine: { fg: colors.mine, tint: colors.mineTint, ink: colors.mineInk },
  ignore: { fg: colors.inkMuted, tint: colors.divider, ink: colors.inkMuted },
} as const;

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const type = {
  display: { fontSize: 32, lineHeight: 38, fontFamily: font.bold },
  title: { fontSize: 24, lineHeight: 30, fontFamily: font.bold },
  titleSm: { fontSize: 22, lineHeight: 28, fontFamily: font.bold },
  amountLg: { fontSize: 28, lineHeight: 34, fontFamily: font.bold, fontVariant: ['tabular-nums'] as const },
  amount: { fontSize: 20, lineHeight: 28, fontFamily: font.bold, fontVariant: ['tabular-nums'] as const },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: font.semibold },
  button: { fontSize: 16, lineHeight: 20, fontFamily: font.semibold },
  small: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: font.regular },
  overline: { fontSize: 13, lineHeight: 16, fontFamily: font.semibold, letterSpacing: 0.5, textTransform: 'uppercase' as const },
} as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24, screen: 20, cardGap: 12 } as const;

export const radius = { card: 16, control: 12, small: 10, pill: 999 } as const;

export const size = { touch: 44, button: 52, chip: 36, input: 52 } as const;

export const shadow = {
  activeCard: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  segment: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
} as const;
