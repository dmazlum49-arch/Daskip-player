import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { DetailLayout } from '../../src/components/Detail';
import { Button, Chip, Empty, PosterRow } from '../../src/components/ui';
import { similar } from '../../src/lib/catalog';
import type { Movie, MovieInfo } from '../../src/lib/types';
import { favKey, useApp } from '../../src/state/AppContext';
import { openPlayer } from '../../src/state/player';
import { colors, font, isTV, layout } from '../../src/theme';

const fmtMin = (sec: number) => `${Math.max(1, Math.round(sec / 60))} Min.`;

export default function MovieScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { catalog, getMovieInfo, movieStream, favorites, toggleFavorite, history } = useApp();
  const router = useRouter();
  const base = catalog?.movieById.get(String(id));
  const main = useMemo(() => catalog?.movies.find((m) => m.id === base?.id || m.alternates?.some((a) => a.id === base?.id)) ?? base, [catalog, base]);
  const versions = useMemo(() => (main ? [main, ...(main.alternates ?? [])] : []), [main]);
  const [version, setVersion] = useState<Movie | undefined>(base);
  const [info, setInfo] = useState<MovieInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!version) return;
    let alive = true;
    setLoading(true);
    getMovieInfo(version)
      .then((i) => alive && setInfo(i))
      .catch(() => alive && setInfo({}))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [version, getMovieInfo]);

  if (!catalog || !main || !version) return <Empty title="Film nicht gefunden" />;

  const progress = history.find((h) => h.key === `movie:${version.id}`);
  const fav = favorites.has(favKey(main));
  const play = (fromStart = false) =>
    openPlayer(router, {
      request: movieStream(version),
      startAt: !fromStart && progress ? progress.position : undefined,
      history: { kind: 'movie', itemId: version.id, title: version.name, image: version.poster },
    });

  return (
    <DetailLayout
      backdrop={info?.backdrop ?? version.backdrop}
      poster={version.poster}
      badge="FILM"
      title={main.name}
      meta={[(info?.year ?? main.year)?.toString(), (info?.rating ?? main.rating) ? `★ ${(info?.rating ?? main.rating)!.toFixed(1)}` : null, info?.duration, info?.genre]}
      plot={info?.plot}
    >
      {loading && !info ? <ActivityIndicator color={colors.accent} style={{ marginTop: 16, alignSelf: 'flex-start' }} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 22 }}>
        <Button
          label={progress ? `Fortsetzen · noch ${fmtMin(progress.duration - progress.position)}` : 'Jetzt ansehen'}
          icon="play"
          onPress={() => play(false)}
          hasTVPreferredFocus
        />
        {progress ? <Button label="Von vorne" variant="secondary" onPress={() => play(true)} /> : null}
        <Button label={fav ? 'Auf der Merkliste' : 'Zur Merkliste'} icon={fav ? 'heartFilled' : 'heart'} variant="secondary" onPress={() => toggleFavorite(favKey(main))} />
      </View>
      {versions.length > 1 ? (
        <View style={{ marginTop: 22 }}>
          <Text style={{ color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginBottom: 8 }}>Versionen</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {versions.map((v, i) => (
              <Chip key={v.id} label={`Version ${i + 1}${v.ext ? ` · ${v.ext.toUpperCase()}` : ''}`} selected={v.id === version.id} onPress={() => setVersion(v)} />
            ))}
          </View>
        </View>
      ) : null}
      {info?.cast ? (
        <Text style={{ color: colors.textFaint, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginTop: 18 }} numberOfLines={2}>
          Mit: {info.cast}
        </Text>
      ) : null}
      <View style={{ marginHorizontal: isTV ? 0 : -layout.padX }}>
        <PosterRow title="Das könnte dir auch gefallen" items={similar(catalog, main)} onPress={(i) => router.replace(`/movie/${i.id}`)} />
      </View>
    </DetailLayout>
  );
}
