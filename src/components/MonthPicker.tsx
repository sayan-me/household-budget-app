import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';

import { lastMonths, monthName } from '../domain/months';
import { colors, radius, size, space, type as typeTokens } from '../theme/tokens';

interface MonthPickerProps {
  value: string;
  latest: string;
  onChange: (month: string) => void;
}

/** Header month; tap → sheet with the last 12 months (screens.md §5). */
export function MonthPicker({ value, latest, onChange }: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.trigger}
        accessibilityRole="button"
        accessibilityLabel={`Month: ${monthName(value)}. Change month`}
      >
        <Text style={styles.triggerText}>{monthName(value)}</Text>
        <ChevronDown size={16} color={colors.inkMuted} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          {lastMonths(latest, 12).map((m) => (
            <Pressable
              key={m}
              onPress={() => {
                onChange(m);
                setOpen(false);
              }}
              style={styles.option}
              accessibilityRole="button"
              accessibilityState={{ selected: m === value }}
            >
              <Text style={[styles.optionText, m === value && styles.selected]}>
                {monthName(m)} {m.slice(0, 4)}
              </Text>
            </Pressable>
          ))}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: size.touch, paddingHorizontal: space.s },
  triggerText: { ...typeTokens.bodyStrong, color: colors.ink },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingVertical: space.s,
    paddingHorizontal: space.screen,
  },
  option: { minHeight: size.touch, justifyContent: 'center' },
  optionText: { ...typeTokens.body, color: colors.ink },
  selected: { fontFamily: typeTokens.bodyStrong.fontFamily, color: colors.ours },
});
