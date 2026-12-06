import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { DetailLayout } from '../../src/components/Detail';
import { Icon } from '../../src/components/Icon';
import { Button, Chip, Empty, ErrorBox, Focusable, PosterRow } from '../../src/components/ui';
import { similar } from '../../src/lib/catalog';
import type { Episode, Series, SeriesInfo } from '../../src/lib/types';
import { favKey, useApp } from '../../src/state/AppContext';
import { openPlayer, type PlayerPayload } from '../../src/state/player';
import { colors, font, isTV, layout, radius, s } from '../../src/theme';

export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { catalog, getSeriesInfo, episodeStream, favorites, toggleFavorite, history } = useApp();
  const router = useRouter();
  const base = catalog?.seriesById.get(String(id));
  const main = useMemo(
    () => catalog?.series.find((x) => x.id === base?.id || x.alternates?.some((a) => a.id === base?.id)) ?? base,
    [catalog, base]
  );
  const [info, setInfo] = useState<SeriesInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [season, setSeason] = useState<number | null>(null);

  const load = useCallback(() => {
    if (!main) return;
    setLoading(true);
    setError(null);
    getSeriesInfo(main)
      .then((i) => {
        setInfo(i);
        setSeason((cur) => cur ?? i.seasons[0] ?? null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [main, getSeriesInfo]);

  useEffect(load, [load]);

  const lastWatched = useMemo(() => history.find((h) => h.kind === 'episode' && h.seriesId === main?.id), [history, main]);
  const episodes = useMemo(() => (info?.episodes ?? []).filter((e) => season === null || e.season === season), [info, season]);

  if (!catalog || !main) return <Empty title="Serie nicht gefunden" />;

  const fav = favorites.has(favKey(main));

  const payloadFor = (series: Series, ep: Episode, startAt?: number): PlayerPayload => {
    const all = info?.episodes ?? [];
    const idx = all.findIndex((e) => e.id === ep.id);
    return {
      request: episodeStream(series, ep),
      startAt,
      history: { kind: 'episode', itemId: ep.id, seriesId: main.id, title: `${series.name} · S${ep.season} F${ep.episode}`, image: series.poster },
      next: () => (idx >= 0 && idx + 1 < all.length ? payloadFor(series, all[idx + 1]) : null),
    };
  };

  const playEpisode = (ep: Episode) => {
    const h = history.find((x) => x.key === `episode:${ep.id}`);
    openPlayer(router, payloadFor(main, ep, h?.position));
  };

  const resumeEp = lastWatched ? info?.episodes.find((e) => e.id === lastWatched.itemId) : undefined;
  const firstEp = info?.episodes[0];

  return (
    <DetailLayout
      backdrop={info?.backdrop ?? main.backdrop}
      poster={main.poster}
      badge="SERIE"
      title={main.name}
      meta={[(info?.year ?? main.year)?.toString(), (info?.rating ?? main.rating) ? `★ ${(info?.rating ?? main.rating)!.toFixed(1)}` : null, info?.seasons.length ? `${info.seasons.length} Staffel${info.seasons.length > 1 ? 'n' : ''}` : null, info?.genre]}
      plot={info?.plot ?? main.plot}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 22 }}>
        {resumeEp || firstEp ? (
          <Button
            label={resumeEp ? `Weiter · S${resumeEp.season} F${resumeEp.episode}` : 'Folge 1 ansehen'}
            icon="play"
            hasTVPreferredFocus
            onPress={() => playEpisode((resumeEp ?? firstEp)!)}
          />
        ) : null}
        <Button label={fav ? 'Auf der Merkliste' : 'Zur Merkliste'} icon={fav ? 'heartFilled' : 'heart'} variant="secondary" onPress={() => toggleFavorite(favKey(main))} />
      </View>

      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 24, alignSelf: 'flex-start' }} /> : null}
      {error ? (
        <View style={{ marginHorizontal: -layout.padX }}>
          <ErrorBox message={`Die Folgen konnten nicht geladen werden. ${error}`} onRetry={load} />
        </View>
      ) : null}

      {info && info.seasons.length > 1 ? (
        <FlatList
          horizontal
          data={info.seasons}
          keyExtractor={(n) => String(n)}
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 24 }}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => <Chip label={`Staffel ${item}`} selected={season === item} onPress={() => setSeason(item)} />}
        />
      ) : null}

      {info && !info.episodes.length && !error ? <Text style={styles.noEps}>Für diese Serie sind beim Anbieter keine Folgen hinterlegt.</Text> : null}

      <View style={{ marginTop: 16, gap: 10 }}>
        {episodes.map((ep) => {
          const h = history.find((x) => x.key === `episode:${ep.id}`);
          return (
            <Focusable key={ep.id} onPress={() => playEpisode(ep)} style={styles.episode} focusedStyle={styles.episodeFocused} scaleOnFocus={false}>
              {(focused) => (
                <>
                  <View style={styles.epThumb}>
                    {ep.image ? <Image source={{ uri: ep.image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                    <View style={styles.epPlay}>
                      <Icon name="play" size={s(16)} color="#fff" />
                    </View>
                    {h && h.duration ? (
                      <View style={styles.epTrack}>
                        <View style={[styles.epBar, { width: `${Math.min(100, (h.position / h.duration) * 100)}%` }]} />
                      </View>
                    ) : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.epTitle, focused && { color: colors.accent }]} numberOfLines={2}>
                      {ep.episode}. {ep.title}
                    </Text>
                    {ep.duration ? <Text style={styles.epMeta}>{ep.duration}</Text> : null}
                    {ep.plot ? (
                      <Text style={styles.epPlot} numberOfLines={2}>
                        {ep.plot}
                      </Text>
                    ) : null}
                  </View>
                </>
              )}
            </Focusable>
          );
        })}
      </View>

      <View style={{ marginHorizontal: isTV ? 0 : -layout.padX }}>
        <PosterRow title="Das könnte dir auch gefallen" items={similar(catalog, main)} onPress={(i) => router.replace(`/series/${i.id}`)} />
      </View>
    </DetailLayout>
  );
}

const styles = StyleSheet.create({
  noEps: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.body, marginTop: 20 },
  episode: { flexDirection: 'row', gap: 14, padding: 8, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent', backgroundColor: colors.surface },
  episodeFocused: { borderColor: colors.accent },
  epThumb: { width: s(140), height: s(80), borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  epPlay: { width: s(34), height: s(34), borderRadius: s(17), backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  epTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.25)' },
  epBar: { height: 3, backgroundColor: colors.accent },
  epTitle: { color: colors.text, fontSize: font.body, fontFamily: 'Manrope_700Bold' },
  epMeta: { color: colors.textFaint, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginTop: 2 },
  epPlot: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginTop: 4 },
});
