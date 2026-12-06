import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { episodeNames, findTrailer, providerEpisodeName, trailerSource, translateTexts, type TrailerSource } from '../../src/b44/extras';
import { DetailLayout } from '../../src/components/Detail';
import { CastRow, GenrePills, SimilarRow } from '../../src/components/DetailSections';
import { Icon } from '../../src/components/Icon';
import { Trailer, trailersSupported, type TrailerHandle } from '../../src/components/Trailer';
import { Button, cleanGenre, Empty, ErrorBox, Focusable, IconButton, ProgressBar } from '../../src/components/ui';
import type { Episode, HistoryEntry, Series, SeriesInfo } from '../../src/lib/types';
import { useI18n, type Lang } from '../../src/i18n';
import { translate } from '../../src/i18n';
import { favKey, useApp } from '../../src/state/AppContext';
import { openPlayer, type PlayerPayload } from '../../src/state/player';
import { black, body, colors, display, isTV, primary, s, white } from '../../src/theme';

type Resume = { episode: Episode; mode: 'start' | 'resume' | 'next' | 'again' } | null;

/** Which episode the main button starts (web: seriesResume.js) */
function seriesResume(episodes: Episode[], history: HistoryEntry[]): Resume {
  if (!episodes.length) return null;
  const ids = new Set(episodes.map((e) => e.id));
  const last = history.find((h) => h.kind === 'episode' && ids.has(h.itemId));
  if (!last) return { episode: episodes[0], mode: 'start' };
  const index = episodes.findIndex((e) => e.id === last.itemId);
  const finished = last.duration > 0 && last.position / last.duration >= 0.95;
  if (!finished) return { episode: episodes[index], mode: 'resume' };
  if (episodes[index + 1]) return { episode: episodes[index + 1], mode: 'next' };
  return { episode: episodes[index], mode: 'again' };
}

function resumeLabel(r: Resume, lang: Lang) {
  const t = (k: string) => translate(lang, k);
  if (!r) return t('detail.play');
  const tag = `S${r.episode.season} E${r.episode.episode}`;
  if (r.mode === 'resume') return `${t('home.continue')} · ${tag}`;
  if (r.mode === 'next') return `${t('series.nextEpisode')} · ${tag}`;
  if (r.mode === 'again') return `${t('series.watchAgain')} · ${tag}`;
  return `${tag} · ${t('detail.play')}`;
}

export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { catalog, getSeriesInfo, episodeStream, favorites, toggleFavorite, history } = useApp();
  const router = useRouter();
  const { t, lang } = useI18n();
  const base = catalog?.seriesById.get(String(id));
  const main = useMemo(() => catalog?.series.find((x) => x.id === base?.id || x.alternates?.some((a) => a.id === base?.id)) ?? base, [catalog, base]);
  const [info, setInfo] = useState<SeriesInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [season, setSeason] = useState<number | null>(null);
  const [plot, setPlot] = useState<string | undefined>();
  const [epPlots, setEpPlots] = useState<Record<string, string>>({});
  const [aiNames, setAiNames] = useState<Record<string, string>>({});
  const [trailer, setTrailer] = useState<TrailerSource | null>(null);
  const [muted, setMuted] = useState(true);
  const trailerRef = useRef<TrailerHandle>(null);

  const load = useCallback(() => {
    if (!main) return;
    setLoading(true);
    setError(null);
    getSeriesInfo(main)
      .then(setInfo)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [main, getSeriesInfo]);

  useEffect(load, [load]);

  const episodes = info?.episodes ?? [];
  const resume = useMemo(() => seriesResume(episodes, history), [episodes, history]);

  // Start on the season of the episode the main button would play
  useEffect(() => {
    if (season === null && info?.seasons.length) setSeason(resume?.episode.season ?? info.seasons[0]);
  }, [info, resume, season]);

  const seasonEpisodes = useMemo(() => episodes.filter((e) => season === null || e.season === season), [episodes, season]);

  // Series plot in the app language
  useEffect(() => {
    const p = info?.plot ?? main?.plot;
    setPlot(p);
    if (!p) return;
    let alive = true;
    translateTexts('de', [p]).then(([t]) => alive && setPlot(t));
    return () => {
      alive = false;
    };
  }, [info?.plot, main?.plot]);

  // Episode descriptions (translated) and missing episode names (AI) for the visible season
  useEffect(() => {
    if (!main || !seasonEpisodes.length) return;
    let alive = true;
    const withPlot = seasonEpisodes.filter((e) => e.plot);
    if (withPlot.length)
      translateTexts('de', withPlot.map((e) => e.plot!)).then((list) => {
        if (!alive) return;
        const m: Record<string, string> = {};
        withPlot.forEach((e, i) => (m[e.id] = list[i]));
        setEpPlots((prev) => ({ ...prev, ...m }));
      });
    const unnamed = seasonEpisodes.filter((e) => !providerEpisodeName(e.title, main.name));
    if (unnamed.length && season !== null)
      episodeNames({ title: main.name, year: main.year, season, numbers: unnamed.map((e) => e.episode), lang }).then((names) => {
        if (!alive) return;
        const m: Record<string, string> = {};
        for (const e of unnamed) if (names[e.episode]) m[e.id] = names[e.episode];
        setAiNames((prev) => ({ ...prev, ...m }));
      });
    return () => {
      alive = false;
    };
  }, [main, seasonEpisodes, season, lang]);

  useEffect(() => {
    if (!main || !trailersSupported) return;
    let alive = true;
    findTrailer({ title: main.name, year: main.year, kind: 'series' }).then((t) => alive && setTrailer(t));
    return () => {
      alive = false;
    };
  }, [main]);

  if (!catalog || !main) return <Empty title="Serie nicht gefunden" />;

  const fav = favorites.has(favKey(main));
  const epTitle = (e: Episode) => providerEpisodeName(e.title, main.name) || aiNames[e.id] || t('series.episode', { n: e.episode });

  const payloadFor = (series: Series, ep: Episode, startAt?: number): PlayerPayload => {
    const idx = episodes.findIndex((e) => e.id === ep.id);
    return {
      request: { ...episodeStream(series, ep), subtitle: `S${ep.season} · F${ep.episode} – ${epTitle(ep)}` },
      startAt,
      history: { kind: 'episode', itemId: ep.id, seriesId: main.id, title: `${series.name} · S${ep.season} F${ep.episode}`, image: ep.image ?? series.poster },
      next: () => (idx >= 0 && idx + 1 < episodes.length ? payloadFor(series, episodes[idx + 1]) : null),
    };
  };

  const playEpisode = (ep: Episode, fromStart = false) => {
    const h = history.find((x) => x.key === `episode:${ep.id}`);
    const done = h && h.duration > 0 && h.position / h.duration >= 0.95;
    openPlayer(router, payloadFor(main, ep, fromStart || done ? undefined : h?.position));
  };

  const rating = info?.rating ?? main.rating;
  const genres = (info?.genre ? info.genre.split(/\s*,\s*/) : [cleanGenre(main.categoryId)]).filter(Boolean).slice(0, 4);
  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    trailerRef.current?.setMuted(next);
  };

  return (
    <DetailLayout
      backdrop={info?.backdrop ?? main.backdrop}
      poster={main.poster}
      badge={t('series.title').toUpperCase()}
      title={main.name}
      meta={[
        (info?.year ?? main.year)?.toString(),
        info?.seasons.length ? (info.seasons.length > 1 ? t('series.seasons', { n: info.seasons.length }) : t('series.season', { n: 1 })) : null,
        rating ? `★ ${rating.toFixed(1).replace('.', ',')}` : null,
        ...genres.slice(0, 2),
      ]}
      plot={plot}
      heroOverlay={trailer ? <Trailer ref={trailerRef} source={trailer} onError={() => setTrailer(null)} /> : null}
      heroAction={trailer ? <IconButton name={muted ? 'volumeOff' : 'volume'} variant="filled" onPress={toggleSound} /> : null}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 24, alignItems: 'center' }}>
        {resume ? (
          <Button label={resumeLabel(resume, lang)} icon="play" hasTVPreferredFocus onPress={() => playEpisode(resume.episode, resume.mode === 'next' || resume.mode === 'again')} />
        ) : null}
        <Button label={fav ? t('detail.inFav') : t('detail.addFav')} icon={fav ? 'heartFilled' : 'heart'} variant="secondary" onPress={() => toggleFavorite(favKey(main))} />
      </View>

      {loading ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 22 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[body(13), { color: colors.muted }]}>{t('series.loading')}</Text>
        </View>
      ) : null}
      {error ? (
        <View style={{ marginHorizontal: -20 }}>
          <ErrorBox message={`${t('series.episodesError')} ${error}`} onRetry={load} />
        </View>
      ) : null}
      {info && !episodes.length && !error ? <Text style={[body(13.5), { color: colors.muted, marginTop: 20 }]}>{t('series.noEpisodes')}</Text> : null}

      {info && info.seasons.length > 1 ? (
        <FlatList
          horizontal
          data={info.seasons}
          keyExtractor={(n) => String(n)}
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 26 }}
          contentContainerStyle={{ gap: 22 }}
          renderItem={({ item }) => (
            <Focusable onPress={() => setSeason(item)} onFocus={isTV ? () => setSeason(item) : undefined} style={{ paddingBottom: 8 }}>
              {(focused) => (
                <>
                  <Text style={[display(isTV ? 16 : 15, 600), { color: season === item || focused ? '#fff' : white(0.45) }]}>{t('series.season', { n: item })}</Text>
                  <View style={{ height: 3, borderRadius: 2, marginTop: 6, backgroundColor: season === item ? colors.primary : focused ? white(0.3) : 'transparent' }} />
                </>
              )}
            </Focusable>
          )}
        />
      ) : null}

      <View style={{ marginTop: 16, gap: 10 }}>
        {seasonEpisodes.map((ep) => {
          const h = history.find((x) => x.key === `episode:${ep.id}`);
          const next = resume?.episode.id === ep.id && resume.mode !== 'start';
          const img = ep.image;
          const desc = epPlots[ep.id] ?? ep.plot;
          return (
            <Focusable key={ep.id} onPress={() => playEpisode(ep)} style={[styles.episode, next && styles.episodeNext]} focusedStyle={styles.episodeFocused}>
              {(focused) => (
                <>
                  {next ? <Text style={[body(9.5, 800), { color: colors.primary, letterSpacing: 1.6, marginBottom: 10 }]}>{t('series.upNextBadge')}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 14 }}>
                    <View style={styles.thumb}>
                      {img ? (
                        <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                      ) : main.backdrop || main.poster ? (
                        <Image source={{ uri: main.backdrop || main.poster }} style={[StyleSheet.absoluteFill, { opacity: 0.7 }]} contentFit="cover" blurRadius={2} cachePolicy="memory-disk" />
                      ) : null}
                      <View style={[StyleSheet.absoluteFill, { backgroundColor: black(focused ? 0.1 : 0.3), alignItems: 'center', justifyContent: 'center' }]}>
                        <Icon name="play" size={s(20)} color="#fff" />
                      </View>
                      <View style={styles.epBadge}>
                        <Text style={[body(10, 700), { color: '#fff' }]}>
                          S{ep.season} E{ep.episode}
                        </Text>
                      </View>
                      {h && h.duration ? <ProgressBar value={h.position / h.duration} height={3} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 }} /> : null}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[body(14.5, 600), { color: focused ? '#fff' : white(0.92) }]} numberOfLines={2}>
                        {epTitle(ep)}
                      </Text>
                      {ep.duration || (h && !next) ? (
                        <Text style={[body(11.5), { color: colors.muted, marginTop: 3 }]} numberOfLines={1}>
                          {[ep.duration, h && h.duration && h.position / h.duration < 0.95 ? t('series.resume') : null].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                      {desc ? (
                        <Text style={[body(12), { color: white(0.45), marginTop: 4 }]} numberOfLines={2}>
                          {desc}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </>
              )}
            </Focusable>
          );
        })}
      </View>

      <GenrePills genres={genres} />
      <CastRow cast={info?.cast ? info.cast.split(/\s*,\s*/).filter(Boolean).map((name) => ({ name })) : undefined} />
      <SimilarRow cat={catalog} item={main} replace />
    </DetailLayout>
  );
}

const styles = StyleSheet.create({
  episode: { padding: s(14), borderRadius: s(22), backgroundColor: white(0.03), borderWidth: 1, borderColor: white(0.06) },
  episodeNext: { backgroundColor: primary(0.07), borderColor: primary(0.4) },
  episodeFocused: { borderColor: colors.primary, backgroundColor: white(0.06) },
  thumb: { width: s(isTV ? 208 : 136), height: s(isTV ? 117 : 77), borderRadius: s(14), overflow: 'hidden', backgroundColor: white(0.06) },
  epBadge: { position: 'absolute', top: 6, right: 6, backgroundColor: black(0.8), borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
});
