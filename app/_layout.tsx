import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';

import { initDatabase } from '../src/db';
import { PdfWebView } from '../src/import/pdfWebView';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    initDatabase();
  }, []);

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) {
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
