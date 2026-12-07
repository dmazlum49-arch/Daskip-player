import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TVFocusGuideView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Focusable, IconButton, Loading, Logo } from '../src/components/ui';
import { FavoritesTab } from '../src/screens/FavoritesTab';
import { HomeTab } from '../src/screens/HomeTab';
import { LiveTab } from '../src/screens/LiveTab';
import { VodTab } from '../src/screens/VodTab';
import { GuideTab } from '../src/screens/GuideTab';
import { useI18n } from '../src/i18n';
import { useApp } from '../src/state/AppContext';
import { body, colors, isTV, layout, primary, s, white } from '../src/theme';

export type TabKey = 'home' | 'movies' | 'series' | 'live' | 'guide' | 'favorites';

// iPTVX-style dock
const TABS: { key: TabKey; label: string }[] = [
  { key: 'home', label: 'nav.forYou' },
  { key: 'movies', label: 'nav.film' },
  { key: 'series', label: 'nav.serie' },
  { key: 'live', label: 'nav.liveShort' },
  { key: 'guide', label: 'nav.guide' },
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
  const clock = useClock();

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
      case 'guide':
        return <GuideTab />;
      case 'favorites':
        return <FavoritesTab />;
    }
  })();

  const dock = (
    <View style={styles.dock}>
      {TABS.map((tb) => {
        const active = tab === tb.key;
        return (
          <Focusable
            key={tb.key}
            onPress={() => selectTab(tb.key)}
            onFocus={() => isTV && selectTab(tb.key)}
            style={[styles.dockTab, active && styles.dockTabActive]}
            focusedStyle={styles.dockTabFocused}
          >
            {(focused) => (
              <Text style={[body(isTV ? 15 : 13, 700), { color: focused ? colors.onPrimary : active ? '#fff' : white(0.6) }]} numberOfLines={1}>
                {t_(tb.label)}
              </Text>
            )}
          </Focusable>
        );
      })}
    </View>
  );
  const icons = (
    <View style={{ flexDirection: 'row', gap: isTV ? s(10) : 2, alignItems: 'center' }}>
      <IconButton name="search" variant={isTV ? 'filled' : undefined} onPress={() => router.push('/search')} accessibilityLabel={t_('nav.search')} />
      <IconButton name="heart" variant={isTV ? 'filled' : undefined} onPress={() => selectTab('favorites')} accessibilityLabel={t_('nav.favorites')} />
      <IconButton name="settings" variant={isTV ? 'filled' : undefined} onPress={() => router.push('/settings')} accessibilityLabel={t_('nav.settings')} />
    </View>
  );

  if (isTV) {
    return (
      <View style={{ flex: 1 }}>
        <TVFocusGuideView autoFocus style={styles.tvNav}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(16), width: s(300) }}>
            <Logo size={30} />
            <Text style={[body(14, 600), { color: white(0.75) }]}>{clock}</Text>
          </View>
          {dock}
          <View style={{ width: s(300), alignItems: 'flex-end' }}>{icons}</View>
        </TVFocusGuideView>
        <TVFocusGuideView autoFocus style={{ flex: 1 }}>
          {content}
        </TVFocusGuideView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <View style={styles.headerRow}>
          <Logo size={26} />
          {icons}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: layout.padX }}>
          {dock}
        </ScrollView>
      </View>
      <View style={{ flex: 1 }}>{content}</View>
    </View>
  );
}

/** "Mo. 07. Dez. · 01:36" */
function useClock() {
  const { locale } = useI18n();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  try {
    const d = now.toLocaleDateString(locale, { weekday: 'short', day: '2-digit', month: 'short' });
    const tm = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    return `${d} · ${tm}`;
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  header: { paddingBottom: 8, backgroundColor: colors.bg },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.padX, paddingBottom: 8 },
  dock: { flexDirection: 'row', gap: isTV ? 4 : 2, backgroundColor: white(0.07), borderWidth: 1, borderColor: white(0.1), borderRadius: 999, padding: isTV ? 6 : 4, alignSelf: 'center' },
  dockTab: { paddingHorizontal: isTV ? s(22) : 14, height: isTV ? s(44) : 34, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  dockTabActive: { backgroundColor: primary(0.3), borderWidth: 1, borderColor: primary(0.6) },
  dockTabFocused: { backgroundColor: colors.primary, transform: [{ scale: 1.05 }] },
  tvNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.padX,
    paddingTop: s(24),
    paddingBottom: s(8),
  },
});
