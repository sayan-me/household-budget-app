import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';

import { getDb, seedCategories } from '../src/db';
import { useDatabaseReady } from '../src/db/ready';
import migrations from '../src/db/migrations/migrations';
import { describeMigrationError } from '../src/db/migrationError';
import { PdfWebView } from '../src/import/pdfWebView';
import { onSyncChange, startSync } from '../src/sync/runtime';
import { getSettings } from '../src/db/household';
import { scheduleReminders } from '../src/notify/reminders';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Always true on phones; on the web test build, waits for SQLite's worker.
  const { ready, error } = useDatabaseReady();
  if (error) return <DatabaseError reason={error} />;
  return ready ? <AppWithDatabase /> : null;
}

export function DatabaseError({ reason }: { reason: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text>Couldn&apos;t open the local database: {reason}</Text>
    </View>
  );
}

function AppWithDatabase() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  // Open the database and migrate before any screen can query it.
  const db = getDb();
  const migrationsState = useMigrations(db, migrations);

  useEffect(() => {
    if (migrationsState.success) {
      seedCategories();
      // Only does anything once this phone is in a household.
      void startSync();
      // Reminder is a shared setting: schedule now and whenever the partner changes it.
      let scheduled = JSON.stringify(getSettings().reminder);
      void scheduleReminders(getSettings().reminder ?? null);
      return onSyncChange(() => {
        const next = JSON.stringify(getSettings().reminder);
        if (next !== scheduled) {
          scheduled = next;
          void scheduleReminders(getSettings().reminder ?? null);
        }
      });
    }
  }, [migrationsState.success]);

  useEffect(() => {
    if (loaded && migrationsState.success) {
      SplashScreen.hideAsync();
    }
  }, [loaded, migrationsState.success]);

  if (migrationsState.error) {
    return <DatabaseError reason={describeMigrationError(migrationsState.error)} />;
  }

  if ((!loaded && !error) || !migrationsState.success) {
    return null;
  }

  return (
    <View style={{ flex: 1 }}>
      <PdfWebView />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="import" />
        <Stack.Screen name="savings" options={{ presentation: 'modal' }} />
        <Stack.Screen name="agenda" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="upcoming/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="funds/[fundId]" />
        <Stack.Screen name="funds/new" />
        <Stack.Screen name="funds/import" />
        <Stack.Screen name="settings" />
      </Stack>
    </View>
  );
}
