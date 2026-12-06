import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch as RNSwitch,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Users,
  X,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';

import {
  colors,
  radius,
  scopeColors,
  shadow,
  size,
  space,
  type as typeTokens,
} from '../theme/tokens';
import { formatINR, SignMode } from '../domain/money';

// ------------------------------------------------------------------
// Screen
// ------------------------------------------------------------------

interface ScreenProps {
  title?: string;
  subtitle?: string;
  back?: 'back' | 'close';
  right?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** False on tab screens: the tab bar already sits over the home-indicator area. */
  bottomInset?: boolean;
  /** When this value changes, the content scrolls back to the top (e.g. next review card). */
  scrollKey?: string | number;
}

export function Screen({
  title,
  subtitle,
  back,
  right,
  children,
  footer,
  bottomInset = true,
  scrollKey,
}: ScreenProps) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  const safeInsets = useSafeAreaInsets();
  const insets = bottomInset ? safeInsets : { ...safeInsets, bottom: 0 };
  const router = useRouter();
  const keyboardOpen = useKeyboardOpen();

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      // iOS: the ScrollView below moves itself (automaticallyAdjustKeyboardInsets).
      // Android (edge-to-edge, so the window no longer resizes): shrink the screen.
      behavior={Platform.OS === 'android' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <View style={styles.headerSide}>
          {back === 'back' && (
            <Pressable
              onPress={() => router.back()}
              style={styles.iconButton}
              accessibilityLabel="Go back"
              accessibilityRole="button"
            >
              <ChevronLeft size={24} color={colors.ink} />
            </Pressable>
          )}
          {back === 'close' && (
            <Pressable
              onPress={() => router.back()}
              style={styles.iconButton}
              accessibilityLabel="Close"
              accessibilityRole="button"
            >
              <X size={24} color={colors.ink} />
            </Pressable>
          )}
        </View>

        <View style={styles.headerCenter}>
          {title ? <Text style={styles.headerTitle}>{title}</Text> : null}
          {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
        </View>

        <View style={styles.headerSide}>{right}</View>
      </View>

      <ScrollView
        ref={scrollRef}
        testID="screen-scroll"
        // Keeps a focused text box above the keyboard: the scroll area gets a
        // bottom inset the height of the keyboard and scrolls the box into view.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={[
          styles.body,
          { paddingBottom: insets.bottom + (footer ? 0 : space.xl) },
        ]}
      >
        {children}
      </ScrollView>

      {/* Hidden while typing: it would only take room from the text box. */}
      {footer && !keyboardOpen ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.m }]} testID="screen-footer">
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setOpen(true)
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setOpen(false)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

// ------------------------------------------------------------------
// Card
// ------------------------------------------------------------------

interface CardProps {
  variant?: 'default' | 'list' | 'good' | 'warn' | 'ours' | 'mine';
  onPress?: () => void;
  children: React.ReactNode;
}

const cardVariants: Record<Exclude<CardProps['variant'], undefined>, ViewStyle> = {
  default: { backgroundColor: colors.surface, borderColor: colors.border },
  list: { backgroundColor: colors.surface, borderColor: colors.border, paddingVertical: 4, paddingHorizontal: space.l },
  good: { backgroundColor: colors.goodTint, borderColor: colors.goodBorder },
  warn: { backgroundColor: colors.warnTint, borderColor: colors.warnBorder },
  ours: { backgroundColor: colors.oursTint, borderColor: colors.ours },
  mine: { backgroundColor: colors.mineTint, borderColor: colors.mine },
};

export function Card({ variant = 'default', onPress, children }: CardProps) {
  const isList = variant === 'list';
  const style = [styles.card, cardVariants[variant], isList && { paddingVertical: 4, paddingHorizontal: space.l }];

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={style} accessibilityRole="button">
        {children}
      </Pressable>
    );
  }

  return <View style={style}>{children}</View>;
}

// ------------------------------------------------------------------
// Row
// ------------------------------------------------------------------

interface RowProps {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  divider?: boolean;
}

export function Row({ title, subtitle, left, right, onPress, divider = true }: RowProps) {
  const content = (
    <View style={[styles.row, divider && styles.rowDivider]}>
      {left ? <View style={styles.rowLeft}>{left}</View> : null}
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.rowRight}>{right}</View> : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {content}
      </Pressable>
    );
  }

  return content;
}

// ------------------------------------------------------------------
// Button
// ------------------------------------------------------------------

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'link' | 'dangerLink';
  label: string;
  icon?: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
}

export function Button({ variant = 'primary', label, icon, onPress, disabled }: ButtonProps) {
  const isPrimary = variant === 'primary';
  const isSecondary = variant === 'secondary';
  const isLink = variant === 'link' || variant === 'dangerLink';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.buttonBase,
        isPrimary && styles.buttonPrimary,
        isSecondary && styles.buttonSecondary,
        isLink && styles.buttonLink,
        variant === 'dangerLink' && { backgroundColor: 'transparent' },
        disabled && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      {icon ? <View style={styles.buttonIcon}>{icon}</View> : null}
      <Text
        style={[
          styles.buttonLabel,
          isPrimary && styles.buttonPrimaryLabel,
          isSecondary && styles.buttonSecondaryLabel,
          isLink && styles.buttonLinkLabel,
          variant === 'dangerLink' && { color: colors.mine },
          disabled && styles.buttonDisabledLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// ScopeButton
// ------------------------------------------------------------------

interface ScopeButtonProps {
  scope: 'mine' | 'ours';
  suggested: boolean;
  onPress: () => void;
}

export function ScopeButton({ scope, suggested, onPress }: ScopeButtonProps) {
  const palette = scopeColors[scope];
  const label = scope === 'mine' ? 'Mine' : 'Ours';
  const Icon = scope === 'mine' ? Lock : Users;

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.scopeButton,
        suggested
          ? { backgroundColor: palette.fg, borderColor: palette.fg }
          : { backgroundColor: colors.surface, borderColor: palette.fg },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon size={18} color={suggested ? colors.surface : palette.fg} />
      <Text
        style={[
          styles.scopeButtonLabel,
          { color: suggested ? colors.surface : palette.fg },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// ScopePill
// ------------------------------------------------------------------

interface ScopePillProps {
  scope: 'mine' | 'ours' | 'ignore';
  onPress?: () => void;
  /** Spoken instead of the plain label, e.g. "Ours. Tap to switch to Mine". */
  accessibilityLabel?: string;
}

export function ScopePill({ scope, onPress, accessibilityLabel }: ScopePillProps) {
  const palette = scopeColors[scope];
  const label = scope === 'ignore' ? 'Ignore' : scope === 'mine' ? 'Mine' : 'Ours';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      // A tappable pill is small to look at, so its touch area is grown to 44 pt (AGENTS.md rule 8).
      hitSlop={onPress ? { top: 10, bottom: 10, left: 4, right: 4 } : undefined}
      style={[styles.scopePill, { backgroundColor: palette.tint }]}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Text style={[styles.scopePillLabel, { color: palette.ink }]}>{label}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Chip
// ------------------------------------------------------------------

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Optional hold action (e.g. rename/delete); also offered to screen readers as an action. */
  onLongPress?: () => void;
  longPressLabel?: string;
}

export function Chip({ label, selected, onPress, onLongPress, longPressLabel = 'Edit' }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.chip, selected && styles.chipSelected]}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityHint={onLongPress ? `Hold to ${longPressLabel.toLowerCase()}` : undefined}
      accessibilityActions={onLongPress ? [{ name: 'longpress', label: longPressLabel }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'longpress') onLongPress?.();
      }}
    >
      <Text style={[styles.chipLabel, selected && styles.chipSelectedLabel]}>{label}</Text>
    </Pressable>
  );
}

// ------------------------------------------------------------------
// SegmentedControl
// ------------------------------------------------------------------

interface SegmentOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps {
  options: SegmentOption[];
  value: string;
  onChange: (value: string) => void;
}

export function SegmentedControl({ options, value, onChange }: SegmentedControlProps) {
  return (
    <View style={styles.segmentTrack}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            {option.icon ? <View style={styles.segmentIcon}>{option.icon}</View> : null}
            <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------
// Banner
// ------------------------------------------------------------------

interface BannerProps {
  tone: 'good' | 'warn' | 'ours' | 'mine' | 'neutral';
  icon?: React.ReactNode;
  title?: string;
  body: string;
}

const bannerPalette: Record<BannerProps['tone'], { bg: string; border: string; ink: string }> = {
  good: { bg: colors.goodTint, border: colors.goodBorder, ink: colors.goodInk },
  warn: { bg: colors.warnTint, border: colors.warnBorder, ink: colors.warnInk },
  ours: { bg: colors.oursTint, border: colors.ours, ink: colors.oursInk },
  mine: { bg: colors.mineTint, border: colors.mine, ink: colors.mineInk },
  neutral: { bg: colors.surfaceSunken, border: colors.border, ink: colors.inkMuted },
};

export function Banner({ tone, icon, title, body }: BannerProps) {
  const palette = bannerPalette[tone];
  return (
    <View style={[styles.banner, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      {icon ? <View style={styles.bannerIcon}>{icon}</View> : null}
      <View style={styles.bannerBody}>
        {title ? (
          <Text style={[styles.bannerTitle, { color: palette.ink }]}>{title}</Text>
        ) : null}
        <Text style={[styles.bannerBodyText, { color: palette.ink }]}>{body}</Text>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// MoneyText
// ------------------------------------------------------------------

interface MoneyTextProps {
  paise: number;
  sign?: SignMode;
  style?: TextStyle;
}

export function MoneyText({ paise, sign = 'auto', style }: MoneyTextProps) {
  return (
    <Text style={[typeTokens.amount, style]}>{formatINR(paise, { sign })}</Text>
  );
}

// ------------------------------------------------------------------
// WeightDots
// ------------------------------------------------------------------

interface WeightDotsProps {
  weight: 1 | 2 | 3;
}

export function WeightDots({ weight }: WeightDotsProps) {
  return (
    <Text
      style={styles.weightDots}
      accessibilityLabel={`Weight ${weight}`}
    >
      {'●'.repeat(weight)}
    </Text>
  );
}

// ------------------------------------------------------------------
// Switch
// ------------------------------------------------------------------

interface SwitchProps {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
}

export function Switch({ value, onChange, label }: SwitchProps) {
  return (
    <Pressable onPress={() => onChange(!value)} style={styles.switchRow} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <Text style={styles.switchLabel}>{label}</Text>
      <RNSwitch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.ink, false: colors.segmentTrack }}
        thumbColor={colors.surface}
      />
    </Pressable>
  );
}

// ------------------------------------------------------------------
// Styles
// ------------------------------------------------------------------

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.screen,
    paddingVertical: space.m,
    minHeight: size.touch,
  },
  headerSide: {
    width: size.touch,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    ...typeTokens.titleSm,
    color: colors.ink,
    textAlign: 'center',
  },
  headerSubtitle: {
    ...typeTokens.small,
    color: colors.inkMuted,
    textAlign: 'center',
    marginTop: space.xs,
  },
  iconButton: {
    width: size.touch,
    height: size.touch,
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: space.screen,
    gap: space.cardGap,
    flexGrow: 1,
  },
  footer: {
    paddingHorizontal: space.screen,
    paddingTop: space.m,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },

  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.l,
    overflow: 'hidden',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  rowLeft: {
    marginRight: space.m,
  },
  rowBody: {
    flex: 1,
  },
  rowRight: {
    marginLeft: space.m,
  },
  rowTitle: {
    ...typeTokens.bodyStrong,
    color: colors.ink,
  },
  rowSubtitle: {
    ...typeTokens.small,
    color: colors.inkMuted,
    marginTop: space.xs,
  },

  buttonBase: {
    minHeight: size.button,
    borderRadius: radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.l,
  },
  buttonPrimary: {
    backgroundColor: colors.ink,
  },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  buttonLink: {
    minHeight: size.touch,
    backgroundColor: 'transparent',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonIcon: {
    marginRight: space.s,
  },
  buttonLabel: {
    ...typeTokens.button,
  },
  buttonPrimaryLabel: {
    color: colors.surface,
  },
  buttonSecondaryLabel: {
    color: colors.ink,
  },
  buttonLinkLabel: {
    color: colors.ours,
  },
  buttonDisabledLabel: {
    color: colors.inkMuted,
  },

  scopeButton: {
    height: 52,
    borderRadius: radius.control,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
  },
  scopeButtonLabel: {
    ...typeTokens.button,
  },

  scopePill: {
    borderRadius: radius.pill,
    paddingHorizontal: space.m,
    paddingVertical: space.xs,
  },
  scopePillLabel: {
    ...typeTokens.small,
    fontFamily: typeTokens.bodyStrong.fontFamily,
  },

  chip: {
    height: size.chip,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space.m,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipSelected: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  chipLabel: {
    ...typeTokens.body,
    color: colors.ink,
  },
  chipSelectedLabel: {
    color: colors.surface,
  },

  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.segmentTrack,
    borderRadius: radius.control,
    padding: 2,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.s,
    borderRadius: radius.small,
  },
  segmentSelected: {
    backgroundColor: colors.surface,
    ...shadow.segment,
  },
  segmentIcon: {
    marginRight: space.xs,
  },
  segmentLabel: {
    ...typeTokens.bodyStrong,
    color: colors.inkMuted,
  },
  segmentLabelSelected: {
    color: colors.ink,
  },

  banner: {
    flexDirection: 'row',
    borderRadius: radius.control,
    borderWidth: 1,
    padding: space.l,
  },
  bannerIcon: {
    marginRight: space.m,
    marginTop: 1,
  },
  bannerBody: {
    flex: 1,
  },
  bannerTitle: {
    ...typeTokens.bodyStrong,
    marginBottom: space.xs,
  },
  bannerBodyText: {
    ...typeTokens.small,
  },

  weightDots: {
    ...typeTokens.caption,
    color: colors.ink,
    letterSpacing: 1,
  },

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.s,
    minHeight: size.touch,
  },
  switchLabel: {
    ...typeTokens.body,
    color: colors.ink,
  },
});

// ------------------------------------------------------------------
// ProgressBar / SplitBar
// ------------------------------------------------------------------

interface ProgressBarProps {
  value: number;
  color: string;
  track: string;
  height?: number;
}

export function ProgressBar({ value, color, track, height = 8 }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <View
      style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      <View style={{ width: `${clamped * 100}%`, height, backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

interface SplitBarProps {
  parts: { value: number; color: string }[];
  height?: number;
}

export function SplitBar({ parts, height = 10 }: SplitBarProps) {
  const total = parts.reduce((t, p) => t + Math.max(0, p.value), 0);
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: colors.divider, gap: 2 }}>
      {total > 0
        ? parts.map((p, i) => <View key={i} style={{ flex: Math.max(0, p.value) / total, backgroundColor: p.color }} />)
        : null}
    </View>
  );
}

// ------------------------------------------------------------------
// StepList (Home "Tonight's plan")
// ------------------------------------------------------------------

interface StepListProps {
  steps: { n: number; title: string; subtitle: string; status: 'todo' | 'current' | 'done'; onPress?: () => void; disabled?: boolean }[];
}

export function StepList({ steps }: StepListProps) {
  return (
    <View>
      {steps.map((step, i) => (
        <Pressable
          key={step.n}
          onPress={step.disabled ? undefined : step.onPress}
          disabled={step.disabled}
          accessibilityRole="button"
          accessibilityState={{ disabled: !!step.disabled }}
          accessibilityLabel={`Step ${step.n}: ${step.title}. ${step.status === 'done' ? 'Done. ' : ''}${step.subtitle}`}
          style={[stepStyles.row, i < steps.length - 1 && stepStyles.divider, step.disabled && stepStyles.muted]}
        >
          <View
            style={[
              stepStyles.circle,
              step.status === 'current' && { backgroundColor: colors.ink },
              step.status === 'done' && { backgroundColor: colors.goodTint },
            ]}
          >
            {step.status === 'done' ? (
              <Check size={16} color={colors.good} />
            ) : (
              <Text style={[stepStyles.n, step.status === 'current' && { color: colors.surface }]}>{step.n}</Text>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={stepStyles.title}>{step.title}</Text>
            <Text style={[stepStyles.subtitle, step.status === 'done' && { color: colors.good }]}>{step.subtitle}</Text>
          </View>
          {step.disabled ? null : <ChevronRight size={18} color={colors.inkMuted} />}
        </Pressable>
      ))}
    </View>
  );
}

const stepStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, minHeight: size.touch },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  muted: { opacity: 0.5 },
  circle: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.divider, alignItems: 'center', justifyContent: 'center' },
  n: { ...typeTokens.small, fontFamily: typeTokens.bodyStrong.fontFamily, color: colors.ink },
  title: { ...typeTokens.bodyStrong, color: colors.ink },
  subtitle: { ...typeTokens.small, color: colors.inkMuted },
});
