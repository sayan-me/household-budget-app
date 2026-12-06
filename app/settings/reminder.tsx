import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Banner, Button, Chip, Row, Screen, Switch } from '../../src/components';
import { getSettings, setSettings } from '../../src/db/household';
import { DEFAULT_REMINDER, nextReminders, reminderDate, reminderLabel, type Reminder, type ReminderRule } from '../../src/domain/reminder';
import { scheduleReminders } from '../../src/notify/reminders';
import { colors, space, type as typeTokens } from '../../src/theme/tokens';

const RULES: { rule: ReminderRule; label: string }[] = [
  { rule: 'first_sunday', label: 'First Sunday' },
  { rule: 'last_sunday', label: 'Last Sunday' },
  { rule: 'first_day', label: '1st of the month' },
];
const HOURS = [10, 18, 19, 20, 21];

// Money Date reminder picker (screens.md §9: day-of-month rule + time).
// Shared, so both phones schedule the same local notification.
export default function ReminderScreen() {
  const saved = getSettings().reminder ?? null;
  const [on, setOn] = useState(saved !== null);
  const [value, setValue] = useState<Reminder>(saved ?? DEFAULT_REMINDER);
  const [denied, setDenied] = useState(false);

  async function save() {
    const reminder = on ? value : null;
    setSettings({ reminder });
    const ok = await scheduleReminders(reminder);
    if (!ok) {
      setDenied(true);
      return;
    }
    router.back();
  }

  return (
    <Screen title="Money Date reminder" back="back">
      <Row title="Remind us both" right={<Switch label="Remind us both" value={on} onChange={setOn} />} divider={false} />
      {on ? (
        <>
          <Text style={styles.label}>Day</Text>
          <View style={styles.chips}>
            {RULES.map((r) => (
              <Chip key={r.rule} label={r.label} selected={value.rule === r.rule} onPress={() => setValue({ ...value, rule: r.rule })} />
            ))}
          </View>
          <Text style={styles.label}>Time</Text>
          <View style={styles.chips}>
            {HOURS.map((h) => (
              <Chip
                key={h}
                label={reminderLabel({ rule: 'first_day', hour: h }).replace('1st of the month, ', '')}
                selected={value.hour === h}
                onPress={() => setValue({ ...value, hour: h })}
              />
            ))}
          </View>
          <Text style={styles.body}>
            {reminderLabel(value)}. Next: {reminderDate(nextReminders(value, new Date(), 1)[0])}.
          </Text>
        </>
      ) : null}
      {denied ? <Banner tone="warn" body="Notifications are off for Money Date. Turn them on in your phone's Settings to get the reminder." /> : null}
      <Button label="Save" onPress={() => void save()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { ...typeTokens.small, color: colors.inkMuted },
  body: { ...typeTokens.body, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
