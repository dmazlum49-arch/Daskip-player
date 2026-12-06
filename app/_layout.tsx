import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Sora_400Regular, Sora_500Medium, Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ambient } from '../src/components/Ambient';
import { I18nProvider } from '../src/i18n';
import { AppProvider } from '../src/state/AppContext';
import { colors } from '../src/theme';

SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});

// Screens are transparent so the ambient glow shows through; navigation colors are dark.
const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: 'transparent', card: colors.bg, primary: colors.primary, border: colors.border, text: '#fff' },
};

export default function RootLayout() {
  const [loaded] = useFonts({
    Sora_400Regular,
    Sora_500Medium,
    Sora_600SemiBold,
    Sora_700Bold,
    Sora_800ExtraBold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
      <I18nProvider>
      <AppProvider>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <Ambient />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: 'transparent' },
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="login" options={{ gestureEnabled: false }} />
            <Stack.Screen name="player" options={{ animation: 'fade', orientation: 'all', contentStyle: { backgroundColor: '#000' } }} />
          </Stack>
        </View>
      </AppProvider>
      </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
