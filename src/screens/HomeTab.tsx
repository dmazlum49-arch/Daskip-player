import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import type { TabKey } from '../../app/index';
import { Hero, LiveRow, PosterRow, ErrorBox } from '../components/ui';
import type { LiveChannel, Movie, Series } from '../lib/types';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { isTV } from '../theme';

export const BOTTOM_PAD = isTV ? 60 : 130;

export function pickFeatured<T extends Movie | Series>(list: T[]): T | undefined {
  const candidates = list.slice(0, 40).filter((x) => x.backdrop || x.poster);
  if (!candidates.length) return list[0];
  // stable per hour so it doesn't jump on every render
  const seed = Math.floor(Date.now() / 3600_000);
  return candidates[seed % candidates.length];
}

export function HomeTab({ onNavigate }: { onNavigate: (t: TabKey) => void }) {
  const { catalog, history, favorites, liveStream, movieStream, error, refresh } = useApp();
  const router = useRouter();
  const cat = catalog!;

  const popularMovies = useMemo(() => [...cat.movies.slice(0, 3000)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 20), [cat]);
  const popularSeries = useMemo(() => [...cat.series.slice(0, 3000)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 20), [cat]);
  const featured = useMemo(() => pickFeatured<Movie | Series>([...popularSeries.slice(0, 10), ...popularMovies.slice(0, 10)]), [popularMovies, popularSeries]);

  const continueItems = useMemo(() => {
    const out: { item: Movie | Series; progress: number }[] = [];
    const seen = new Set<string>();
    for (const h of history) {
      if (h.kind === 'live') continue;
      const item = h.kind === 'movie' ? cat.movieById.get(h.itemId) : h.seriesId ? cat.seriesById.get(h.seriesId) : undefined;
      if (!item || seen.has(favKey(item))) continue;
      seen.add(favKey(item));
      out.push({ item, progress: h.duration ? h.position / h.duration : 0 });
      if (out.length >= 20) break;
    }
    return out;
  }, [history, cat]);

  const liveChannels = useMemo(() => {
    const favs = cat.live.filter((c) => favorites.has(favKey(c)));
    const recent = history
      .filter((h) => h.kind === 'live')
      .map((h) => cat.liveById.get(h.itemId))
      .filter(Boolean) as LiveChannel[];
    const merged = [...recent, ...favs];
    const unique = [...new Map(merged.map((c) => [c.id, c])).values()];
    return unique.length ? unique.slice(0, 20) : cat.live.slice(0, 20);
  }, [cat, favorites, history]);

  const topMovieCats = useMemo(() => cat.categories.movie.slice(0, 3), [cat]);

  const openItem = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const playChannel = (c: LiveChannel, list: LiveChannel[]) =>
    openPlayer(router, {
      request: liveStream(c),
      channels: list,
      channelIndex: list.indexOf(c),
      history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
    });

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: BOTTOM_PAD }} showsVerticalScrollIndicator={false}>
      {featured ? (
        <Hero
          image={('backdrop' in featured && featured.backdrop) || featured.poster}
          title={featured.name}
          meta={featured.year ? String(featured.year) : undefined}
          hasTVPreferredFocus
          onPlay={() => {
            if (featured.kind === 'movie') {
              openPlayer(router, {
                request: movieStream(featured),
                history: { kind: 'movie', itemId: featured.id, title: featured.name, image: featured.poster },
              });
            } else openItem(featured);
          }}
          onInfo={() => openItem(featured)}
        />
      ) : (
        <View style={{ height: 100 }} />
      )}
      {error ? <ErrorBox message={error} onRetry={() => refresh().catch(() => {})} /> : null}
      <PosterRow
        title="Weiter ansehen"
        items={continueItems.map((c) => c.item)}
        progressFor={(i) => continueItems.find((c) => c.item === i)?.progress}
        onPress={openItem}
      />
      <LiveRow
        title={liveChannels.length && favorites.size ? 'Deine Sender' : 'Jetzt live'}
        channels={liveChannels}
        onPress={(c) => playChannel(c, liveChannels)}
        action="Alle anzeigen"
        onAction={() => onNavigate('live')}
      />
      <PosterRow title="Beliebte Filme" badge="TOP" items={popularMovies} onPress={openItem} action="Alle anzeigen" onAction={() => onNavigate('movies')} />
      <PosterRow title="Beliebte Serien" items={popularSeries} onPress={openItem} action="Alle anzeigen" onAction={() => onNavigate('series')} />
      <PosterRow title="Neue Filme" badge="NEU" items={cat.movies.slice(0, 20)} onPress={openItem} action="Alle anzeigen" onAction={() => onNavigate('movies')} />
      <PosterRow title="Neue Serien" items={cat.series.slice(0, 20)} onPress={openItem} action="Alle anzeigen" onAction={() => onNavigate('series')} />
      {topMovieCats.map((c) => (
        <PosterRow
          key={c.id}
          title={c.name}
          items={(cat.byCategory.get(`movie:${c.id}`) ?? []).slice(0, 20) as Movie[]}
          onPress={openItem}
          action="Alle anzeigen"
          onAction={() => router.push({ pathname: '/browse', params: { kind: 'movie', cat: c.id } })}
        />
      ))}
    </ScrollView>
  );
}
