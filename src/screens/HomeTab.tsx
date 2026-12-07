import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { TabKey } from '../../app/index';
import { Icon } from '../components/Icon';
import { Button, ContinueRow, ErrorBox, Hero, LiveRow, PosterRow, RowFrame } from '../components/ui';
import type { HistoryEntry, LiveChannel, Movie, Series } from '../lib/types';
import { useI18n } from '../i18n';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { body, colors, display, isTV, layout, s, white } from '../theme';

export const BOTTOM_PAD = isTV ? 60 : 130;

export const byScore = <T extends { score?: number }>(list: T[]) => [...list].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

/** Same as the web app: items with an image, spotlight-sorted. */
export function pickFeatured<T extends Movie | Series>(list: T[], n = 5): T[] {
  return byScore(list.filter((x) => x.backdrop || x.poster)).slice(0, n);
}

export function HomeTab({ onNavigate, grabFocus = false }: { onNavigate: (t: TabKey) => void; grabFocus?: boolean }) {
  const { catalog, history, favorites, liveStream, movieStream, error, reloadCatalog } = useApp();
  const router = useRouter();
  const { t } = useI18n();
  const cat = catalog!;

  const { featured, popular, recent, shows } = useMemo(() => {
    // limit the pools so sorting stays fast on 250,000 titles
    const top = [...cat.moviesByScore.slice(0, 60), ...cat.seriesByScore.slice(0, 60)] as (Movie | Series)[];
    const recent40 = ([...cat.movies.slice(0, 40), ...cat.series.slice(0, 40)] as (Movie | Series)[])
      .sort((a, b) => (b.added ?? 0) - (a.added ?? 0))
      .slice(0, 40);
    return {
      featured: pickFeatured(top),
      popular: cat.moviesByScore.slice(0, 20),
      recent: byScore(recent40).slice(0, 20),
      shows: cat.seriesByScore.slice(0, 20),
    };
  }, [cat]);

  const continueItems = useMemo(() => {
    const out: { item: Movie | Series; entry: HistoryEntry }[] = [];
    const seen = new Set<string>();
    for (const h of history) {
      if (h.kind === 'live' || h.position <= 10 || (h.duration && h.position / h.duration >= 0.95)) continue;
      const item = h.kind === 'movie' ? cat.movieById.get(h.itemId) : h.seriesId ? cat.seriesById.get(h.seriesId) : undefined;
      if (!item || seen.has(favKey(item))) continue;
      seen.add(favKey(item));
      out.push({ item, entry: h });
      if (out.length >= 12) break;
    }
    return out;
  }, [history, cat]);

  const channels = useMemo(() => {
    const recentIds = history.filter((h) => h.kind === 'live').map((h) => h.itemId);
    const recentCh = recentIds.map((id) => cat.liveById.get(id)).filter(Boolean) as LiveChannel[];
    const rest = cat.live.slice(0, 40).filter((c) => !recentIds.includes(c.id));
    return [...recentCh, ...rest].slice(0, 20);
  }, [cat, history]);

  const favItems = useMemo(() => {
    const out: (Movie | Series)[] = [];
    for (const key of favorites) {
      const id = key.slice(key.indexOf(':') + 1);
      const item = key.startsWith('movie:') ? cat.movieById.get(id) : key.startsWith('series:') ? cat.seriesById.get(id) : undefined;
      if (item) out.push(item);
      if (out.length >= 20) break;
    }
    return out;
  }, [cat, favorites]);

  const openItem = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const playChannel = (c: LiveChannel, list: LiveChannel[]) =>
    openPlayer(router, {
      request: liveStream(c),
      channels: list,
      channelIndex: list.indexOf(c),
      history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
    });
  const playFeatured = (i: number) => {
    const f = featured[i];
    if (!f) return;
    if (f.kind === 'movie') openPlayer(router, { request: movieStream(f), history: { kind: 'movie', itemId: f.id, title: f.name, image: f.poster } });
    else openItem(f);
  };

  const empty = !cat.movies.length && !cat.series.length && !cat.live.length;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: BOTTOM_PAD }} showsVerticalScrollIndicator={false}>
      <Hero
        items={featured.map((f) => ({ key: favKey(f), image: f.backdrop || f.poster, title: f.name, year: f.year }))}
        hasTVPreferredFocus={grabFocus}
        onPlay={playFeatured}
        onInfo={(i) => featured[i] && openItem(featured[i])}
      />
      <View style={{ marginTop: featured.length ? -s(40) : 0 }}>
        {error ? <ErrorBox message={error} onRetry={() => reloadCatalog().catch(() => {})} /> : null}
        {empty ? (
          <View style={{ marginHorizontal: layout.padX, padding: 24, borderRadius: s(20), backgroundColor: colors.card, maxWidth: s(512) }}>
            <Text style={[display(20, 600), { color: '#fff' }]}>{t('home.emptyTitle')}</Text>
            <Text style={[body(13.5), { color: colors.muted, marginTop: 8 }]}>{t('home.emptyText')}</Text>
            <Button label={t('home.manage')} variant="secondary" compact onPress={() => router.push('/settings')} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
          </View>
        ) : null}
        <ContinueRow
          entries={continueItems}
          onPress={({ item, entry }) => {
            if (item.kind === 'movie')
              openPlayer(router, { request: movieStream(item), startAt: entry.position, history: { kind: 'movie', itemId: item.id, title: item.name, image: item.poster } });
            else openItem(item);
          }}
        />
        <PosterRow title={t('nav.movies')} items={popular} onPress={openItem} action={t('common.all')} onAction={() => onNavigate('movies')} />
        <PosterRow title={t('home.recent')} items={recent} onPress={openItem} />
        <PosterRow title={t('nav.series')} items={shows} onPress={openItem} action={t('common.all')} onAction={() => onNavigate('series')} />
        <LiveRow title={t('home.liveRow')} channels={channels} onPress={(c) => playChannel(c, channels)} action={t('common.all')} onAction={() => onNavigate('live')} />
        {favItems.length ? (
          <PosterRow title={t('home.favRow')} items={favItems} onPress={openItem} />
        ) : (
          <RowFrame title={t('home.favRow')}>
            <View style={{ marginHorizontal: layout.padX, height: s(160), maxWidth: s(512), borderRadius: s(16), backgroundColor: colors.card, borderWidth: 1, borderColor: white(0.05), alignItems: 'center', justifyContent: 'center', padding: 20 }}>
              <Icon name="heart" size={s(24)} color={colors.primary} />
              <Text style={[body(13.5), { color: colors.muted, textAlign: 'center', marginTop: 12 }]}>{t('home.favHint')}</Text>
            </View>
          </RowFrame>
        )}
      </View>
    </ScrollView>
  );
}
