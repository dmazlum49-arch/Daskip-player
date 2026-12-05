import { Redirect, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../src/components/Icon';
import { Focusable, IconButton, Loading, Logo } from '../src/components/ui';
import { FavoritesTab } from '../src/screens/FavoritesTab';
import { HomeTab } from '../src/screens/HomeTab';
import { LiveTab } from '../src/screens/LiveTab';
import { VodTab } from '../src/screens/VodTab';
import { useApp } from '../src/state/AppContext';
import { colors, font, isTV, layout, s } from '../src/theme';

export type TabKey = 'home' | 'live' | 'movies' | 'series' | 'favorites';

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'live', label: 'Live-TV', icon: 'tv' },
  { key: 'movies', label: 'Filme', icon: 'film' },
  { key: 'series', label: 'Serien', icon: 'series' },
  { key: 'favorites', label: 'Favoriten', icon: 'heart' },
];

export default function Main() {
  const { booting, source, catalog, loadingLabel, error } = useApp();
  const [tab, setTab] = useState<TabKey>('home');
  const router = useRouter();
  const insets = useSafeAreaInsets();

  if (booting) return <Loading />;
  if (!source) return <Redirect href="/login" />;
  if (!catalog) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {error ? (
          <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
            <Logo />
            <Text style={{ color: colors.error, fontSize: font.body, marginTop: 20 }}>{error}</Text>
            <Focusable onPress={() => router.push('/settings')} style={{ marginTop: 20 }}>
              <Text style={{ color: colors.accent, fontSize: font.body }}>Zu den Einstellungen</Text>
            </Focusable>
          </View>
        ) : (
          <Loading label={loadingLabel ?? 'Playlist wird geladen …'} />
        )}
      </View>
    );
  }

  const content = (() => {
    switch (tab) {
      case 'home':
        return <HomeTab onNavigate={setTab} />;
      case 'live':
        return <LiveTab />;
      case 'movies':
        return <VodTab kind="movie" />;
      case 'series':
        return <VodTab kind="series" />;
      case 'favorites':
        return <FavoritesTab />;
    }
  })();

  if (isTV) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={[styles.tvNav]}>
          <Logo size={s(30)} />
          <View style={styles.tvTabs}>
            {TABS.map((t) => (
              <Focusable
                key={t.key}
                onPress={() => setTab(t.key)}
                onFocus={() => setTab(t.key)}
                style={[styles.tvTab, tab === t.key && styles.tvTabActive]}
                focusedStyle={styles.tvTabFocused}
                scaleOnFocus={false}
              >
                {(focused) => (
                  <>
                    <Icon name={t.icon} size={s(20)} color={focused ? '#04131C' : tab === t.key ? colors.accent : colors.textDim} />
                    <Text style={[styles.tvTabText, tab === t.key && { color: colors.accent }, focused && { color: '#04131C' }]}>{t.label}</Text>
                  </>
                )}
              </Focusable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton name="search" onPress={() => router.push('/search')} />
            <IconButton name="settings" onPress={() => router.push('/settings')} />
          </View>
        </View>
        <View style={{ flex: 1 }}>{content}</View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>{content}</View>
      <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Logo size={30} />
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <IconButton name="search" onPress={() => router.push('/search')} />
          <IconButton name="settings" onPress={() => router.push('/settings')} />
        </View>
      </View>
      <View style={[styles.tabBar, { bottom: Math.max(insets.bottom, 10) }]}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Focusable key={t.key} onPress={() => setTab(t.key)} style={[styles.tabItem, active && styles.tabItemActive]} scaleOnFocus={false}>
              <Icon name={t.icon} size={22} color={active ? colors.accent : colors.textDim} />
              <Text style={[styles.tabLabel, active && { color: colors.accent }]} numberOfLines={1}>
                {t.label}
              </Text>
            </Focusable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.padX,
    paddingBottom: 8,
  },
  tabBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    backgroundColor: 'rgba(16,19,24,0.96)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 6,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 22, gap: 3 },
  tabItemActive: { backgroundColor: colors.accentDark },
  tabLabel: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  tvNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.padX,
    paddingTop: s(24),
    paddingBottom: s(12),
  },
  tvTabs: { flexDirection: 'row', gap: s(8) },
  tvTab: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: s(18), height: s(46), borderRadius: 999, borderWidth: 2, borderColor: 'transparent' },
  tvTabActive: { backgroundColor: colors.accentDark },
  tvTabFocused: { backgroundColor: colors.accent, borderColor: '#fff' },
  tvTabText: { color: colors.textDim, fontSize: font.body, fontWeight: '700' },
});
