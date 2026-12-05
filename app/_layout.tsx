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
import migrations from '../src/db/migrations/migrations';
import { PdfWebView } from '../src/import/pdfWebView';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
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
    }
  }, [migrationsState.success]);

  useEffect(() => {
    if (loaded && migrationsState.success) {
      SplashScreen.hideAsync();
    }
  }, [loaded, migrationsState.success]);

  if (migrationsState.error) {
    // Drizzle wraps the SQLite error: its message is only the failing SQL,
    // and the real reason (e.g. "table already exists") is in `cause`.
    const { cause } = migrationsState.error as Error & { cause?: unknown };
    const reason = cause instanceof Error ? cause.message : migrationsState.error.message;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>Couldn&apos;t open the local database: {reason}</Text>
      </View>
    );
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
        <Stack.Screen name="settings" />
      </Stack>
    </View>
  );
}
