import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChannelRow, Empty, PosterRow, SectionHeader } from '../components/ui';
import type { LiveChannel, Movie, Series } from '../lib/types';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { colors, font, isTV, layout, s } from '../theme';
import { BOTTOM_PAD } from './HomeTab';

export function FavoritesTab() {
  const { catalog, favorites, liveStream } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { live, movies, series } = useMemo(() => {
    const live: LiveChannel[] = [];
    const movies: Movie[] = [];
    const series: Series[] = [];
    for (const key of favorites) {
      const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
      if (kind === 'live') {
        const c = cat.liveById.get(id);
        if (c) live.push(c);
      } else if (kind === 'movie') {
        const m = cat.movieById.get(id);
        if (m) movies.push(m);
      } else if (kind === 'series') {
        const x = cat.seriesById.get(id);
        if (x) series.push(x);
      }
    }
    return { live, movies, series };
  }, [cat, favorites]);

  const open = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const empty = !live.length && !movies.length && !series.length;

  return (
    <ScrollView contentContainerStyle={{ paddingTop: isTV ? s(8) : insets.top + 60, paddingBottom: BOTTOM_PAD }}>
      <Text style={{ color: colors.text, fontSize: font.h1, fontFamily: 'Sora_700Bold', paddingHorizontal: layout.padX }}>Favoriten</Text>
      {empty ? (
        <Empty title="Noch keine Favoriten" text="Speichere Sender, Filme und Serien mit dem Herz, damit sie hier erscheinen." />
      ) : null}
      <PosterRow title="Filme" items={movies} onPress={open} />
      <PosterRow title="Serien" items={series} onPress={open} />
      {live.length ? (
        <View style={{ marginTop: 26 }}>
          <SectionHeader title={`Sender (${live.length})`} />
          {live.map((c) => (
            <ChannelRow
              key={c.id}
              ch={c}
              onPress={() =>
                openPlayer(router, {
                  request: liveStream(c),
                  channels: live,
                  channelIndex: live.indexOf(c),
                  history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
                })
              }
            />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
