import { Redirect, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TVFocusGuideView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../src/components/Icon';
import { Button, Focusable, IconButton, Loading, Logo } from '../src/components/ui';
import { FavoritesTab } from '../src/screens/FavoritesTab';
import { HomeTab } from '../src/screens/HomeTab';
import { LiveTab } from '../src/screens/LiveTab';
import { VodTab } from '../src/screens/VodTab';
import { useI18n } from '../src/i18n';
import { useApp } from '../src/state/AppContext';
import { body, colors, isTV, layout, primary, s, white } from '../src/theme';

export type TabKey = 'home' | 'live' | 'movies' | 'series' | 'favorites';

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: 'home', label: 'nav.home', icon: 'home' },
  { key: 'live', label: 'nav.live', icon: 'tv' },
  { key: 'movies', label: 'nav.movies', icon: 'film' },
  { key: 'series', label: 'nav.series', icon: 'series' },
  { key: 'favorites', label: 'nav.favorites', icon: 'heart' },
];

export default function Main() {
  const { booting, source, catalog, loadingLabel, error, reloadCatalog } = useApp();
  const [tab, setTab] = useState<TabKey>('home');
  // TV: only the very first screen grabs focus; after that focus stays where the user put it (e.g. in the dock)
  const tabChanged = useRef(false);
  const grabFocus = !tabChanged.current;
  const selectTab = (k: TabKey) => {
    if (k !== tab) tabChanged.current = true;
    setTab(k);
  };
  const { t: t_ } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  if (booting) return <Loading />;
  if (!source) return <Redirect href="/login" />;
  if (!catalog) {
    return error ? (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Logo size={36} />
        <Text style={[body(14), { color: white(0.8), marginTop: 24, textAlign: 'center', maxWidth: 420 }]}>{error}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
          <Button label={t_('movies.retry')} icon="refresh" onPress={() => reloadCatalog().catch(() => {})} hasTVPreferredFocus />
          <Button label={t_('nav.settings')} variant="secondary" onPress={() => router.push('/settings')} />
        </View>
      </View>
    ) : (
      <Loading label={loadingLabel ?? t_('playlist.loading')} />
    );
  }

  const content = (() => {
    switch (tab) {
      case 'home':
        return <HomeTab onNavigate={selectTab} grabFocus={grabFocus} />;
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
      <View style={{ flex: 1 }}>
        <TVFocusGuideView autoFocus style={styles.tvNav}>
          <Logo size={30} />
          <View style={styles.tvTabs}>
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <Focusable
                  key={t.key}
                  onPress={() => selectTab(t.key)}
                  onFocus={() => selectTab(t.key)}
                  style={[styles.tvTab, active && styles.tvTabActive]}
                  focusedStyle={styles.tvTabFocused}
                >
                  {(focused) => (
                    <>
                      <Icon name={t.icon} size={s(16)} color={focused ? colors.onPrimary : active ? colors.primary : white(0.55)} />
                      <Text style={[body(13.5, 700), { color: focused ? colors.onPrimary : active ? colors.primary : white(0.55) }]}>{t_(t.label)}</Text>
                    </>
                  )}
                </Focusable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton name="search" variant="filled" onPress={() => router.push('/search')} accessibilityLabel={t_('nav.search')} />
            <IconButton name="settings" variant="filled" onPress={() => router.push('/settings')} accessibilityLabel={t_('nav.settings')} />
          </View>
        </TVFocusGuideView>
        <TVFocusGuideView autoFocus style={{ flex: 1 }}>
          {content}
        </TVFocusGuideView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{content}</View>
      <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Logo size={28} />
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <IconButton name="search" onPress={() => router.push('/search')} accessibilityLabel={t_('nav.search')} />
          <IconButton name="settings" onPress={() => router.push('/settings')} accessibilityLabel={t_('nav.settings')} />
        </View>
      </View>
      <View pointerEvents="box-none" style={[styles.navWrap, { paddingBottom: insets.bottom + 10 }]}>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Focusable key={t.key} onPress={() => setTab(t.key)} style={[styles.tabItem, active && styles.tabItemActive]}>
                <Icon name={t.icon} size={18} color={active ? colors.primary : white(0.45)} />
                <Text style={[body(10, 700), { color: active ? colors.primary : white(0.45), letterSpacing: -0.2 }]} numberOfLines={1}>
                  {t_(t.label)}
                </Text>
              </Focusable>
            );
          })}
        </View>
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
  navWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'center' },
  tabBar: {
    width: '100%',
    maxWidth: 448,
    flexDirection: 'row',
    gap: 4,
    backgroundColor: 'rgba(10,10,12,0.92)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: white(0.08),
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.9,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 20 },
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 20, gap: 4 },
  tabItemActive: { backgroundColor: primary(0.16) },
  tvNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.padX,
    paddingTop: s(24),
    paddingBottom: s(12),
  },
  tvTabs: { flexDirection: 'row', gap: 4, backgroundColor: white(0.045), borderWidth: 1, borderColor: white(0.08), borderRadius: 999, padding: 6 },
  tvTab: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: s(18), height: s(40), borderRadius: 999 },
  tvTabActive: { backgroundColor: primary(0.16) },
  tvTabFocused: { backgroundColor: colors.primary },
});
