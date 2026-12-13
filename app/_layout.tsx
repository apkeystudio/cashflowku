// Suppress expo-notifications warnings in Expo Go (must be first import)
import '@/utils/suppressNotificationWarnings';

import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { DatabaseProvider } from '@/database';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { requestPermissionsAsync } from '@/utils/notifications';
import { RecurringTransactionProcessor } from '@/components/RecurringTransactionProcessor';
import { useEffect } from 'react';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    // Request notification permissions when the app starts
    requestPermissionsAsync().then((result: any) => {
      console.log('Notification permission status:', result?.status);
    });
  }, []);

  return (
    <DatabaseProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="home" options={{ headerShown: false }} />
          <Stack.Screen name="cashflow" options={{ headerShown: false }} />
          <Stack.Screen name="calendar" options={{ headerShown: false }} />
          <Stack.Screen name="add_new" options={{ headerShown: false }} />
          <Stack.Screen name="list_ketegori" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        </Stack>
        <RecurringTransactionProcessor />
        <StatusBar style="auto" />
      </ThemeProvider>
    </DatabaseProvider>
  );
}
