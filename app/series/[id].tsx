import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { episodeNames, findTrailer, providerEpisodeName, trailerSource, translateTexts, type TrailerSource } from '../../src/b44/extras';
import { CastRow, SimilarRow } from '../../src/components/DetailSections';
import { Icon, type IconName } from '../../src/components/Icon';
import { Trailer, trailersSupported, type TrailerHandle } from '../../src/components/Trailer';
import { Button, cleanGenre, Empty, ErrorBox, Focusable, IconButton, ProgressBar } from '../../src/components/ui';
import type { Episode, HistoryEntry, Series, SeriesInfo } from '../../src/lib/types';
import { useI18n, type Lang } from '../../src/i18n';
import { translate } from '../../src/i18n';
import { favKey, useApp } from '../../src/state/AppContext';
import { openPlayer, type PlayerPayload } from '../../src/state/player';
import { black, body, colors, display, isTV, layout, primary, s, white } from '../../src/theme';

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
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();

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

  const seasonsN = info?.seasons.length ?? 0;
  const resumeH = resume ? history.find((x) => x.key === `episode:${resume.episode.id}`) : undefined;
  const leftMin = resume?.mode === 'resume' && resumeH && resumeH.duration ? Math.max(1, Math.round((resumeH.duration - resumeH.position) / 60)) : null;
  const castNames = info?.cast ? info.cast.split(/\s*,\s*/).filter(Boolean) : [];
  const img = info?.backdrop ?? main.backdrop ?? main.poster;
  const heroH = isTV ? winH : Math.max(winH * 0.72, 460);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
      <View style={{ height: heroH }}>
        {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" blurRadius={info?.backdrop || main.backdrop ? 0 : 20} /> : null}
        {trailer ? <Trailer ref={trailerRef} source={trailer} onError={() => setTrailer(null)} /> : null}
        <LinearGradient colors={[colors.bg, 'rgba(7,7,8,0.75)', 'rgba(7,7,8,0)']} locations={[0, 0.45, 0.85]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(7,7,8,0.5)', 'rgba(7,7,8,0)', 'rgba(7,7,8,0.2)', colors.bg]} locations={[0, 0.25, 0.6, 1]} style={StyleSheet.absoluteFill} />

        {!isTV ? (
          <View style={{ position: 'absolute', top: insets.top + 8, left: 12 }}>
            <IconButton name="back" onPress={() => router.back()} style={styles.back} accessibilityLabel={t('common.back')} />
          </View>
        ) : null}
        {resume && resume.mode !== 'start' ? (
          <Text style={[body(isTV ? 13 : 11, 700), styles.topTag, { top: isTV ? s(40) : insets.top + 18 }]} numberOfLines={1}>
            S{resume.episode.season} E{resume.episode.episode} · {epTitle(resume.episode)}
          </Text>
        ) : null}

        <View style={[styles.heroBody, { bottom: s(isTV ? 120 : 84) }]}>
          <Text style={[body(isTV ? 14 : 11, 800), { color: white(0.85), letterSpacing: 1.6 }]} numberOfLines={1}>
            {[t('common.series'), ...genres.slice(0, 3)].join(' · ').toUpperCase()}
          </Text>
          <Text style={[display(isTV ? 66 : 36, 800), styles.bigTitle]} numberOfLines={2} adjustsFontSizeToFit>
            {main.name.toUpperCase()}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(12), marginTop: s(12) }}>
            {[info?.year ?? main.year, seasonsN ? (seasonsN > 1 ? t('series.seasons', { n: seasonsN }) : t('series.season', { n: 1 })) : null]
              .filter(Boolean)
              .map((m, i) => (
                <Text key={i} style={[body(isTV ? 15 : 12.5, 700), { color: white(0.85) }]}>
                  {String(m)}
                </Text>
              ))}
            {rating ? (
              <Text style={[body(isTV ? 15 : 12.5, 700), { color: white(0.85) }]}>
                <Text style={{ color: colors.star }}>★ </Text>
                {rating.toFixed(1).replace('.', ',')}
              </Text>
            ) : null}
          </View>
          {plot ? (
            <Text style={[body(isTV ? 17 : 13.5, 500), styles.heroPlot]} numberOfLines={isTV ? 4 : 3}>
              {plot}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {resume ? (
              <View style={{ alignItems: 'center' }}>
                <Focusable
                  onPress={() => playEpisode(resume.episode, resume.mode === 'next' || resume.mode === 'again')}
                  hasTVPreferredFocus
                  style={styles.playBtn}
                  focusedStyle={styles.playBtnFocused}
                  scaleOnFocus
                >
                  <Icon name="play" size={s(isTV ? 22 : 17)} color={colors.onPrimary} strokeWidth={2.6} />
                  <Text style={[body(isTV ? 18 : 14.5, 800), { color: colors.onPrimary }]}>{resumeLabel(resume, lang)}</Text>
                </Focusable>
                {leftMin ? <Text style={[body(isTV ? 13 : 11, 600), { color: white(0.75), marginTop: 8 }]}>{t('series.resumeLeft', { n: leftMin })}</Text> : null}
              </View>
            ) : loading ? (
              <ActivityIndicator color={colors.primary} />
            ) : null}
            <RoundIcon name={fav ? 'heartFilled' : 'heart'} active={fav} onPress={() => toggleFavorite(favKey(main))} label={fav ? t('detail.inFav') : t('detail.addFav')} />
            {trailer ? <RoundIcon name={muted ? 'volumeOff' : 'volume'} onPress={toggleSound} label="Trailer" /> : null}
            {resume ? <RoundIcon name="refresh" onPress={() => playEpisode(resume.episode, true)} label={t('series.watchAgain')} /> : null}
          </View>
        </View>

        {castNames.length && isTV ? (
          <Text style={[body(14, 700), styles.castLine]} numberOfLines={2}>
            {t('series.with', { names: castNames.slice(0, 3).join(', ') })}
          </Text>
        ) : null}

        {info && info.seasons.length > 1 ? (
          <FlatList
            horizontal
            data={info.seasons}
            keyExtractor={(n) => String(n)}
            showsHorizontalScrollIndicator={false}
            style={styles.seasonBar}
            contentContainerStyle={{ gap: s(12), paddingHorizontal: layout.padX }}
            renderItem={({ item }) => (
              <Focusable onPress={() => setSeason(item)} style={[styles.seasonPill, season === item && styles.seasonPillActive]} focusedStyle={styles.seasonPillFocused}>
                {(focused) => <Text style={[body(isTV ? 16 : 13, 700), { color: focused ? colors.onPrimary : season === item ? '#fff' : white(0.75) }]}>{t('series.season', { n: item })}</Text>}
              </Focusable>
            )}
          />
        ) : null}
      </View>

      {error ? <ErrorBox message={`${t('series.episodesError')} ${error}`} onRetry={load} /> : null}
      {info && !episodes.length && !error ? <Text style={[body(13.5), { color: colors.muted, marginTop: 20, paddingHorizontal: layout.padX }]}>{t('series.noEpisodes')}</Text> : null}

      {seasonEpisodes.length ? (
        <FlatList
          horizontal
          data={seasonEpisodes}
          keyExtractor={(e) => e.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: s(isTV ? 22 : 14), paddingHorizontal: layout.padX, paddingVertical: s(10) }}
          initialScrollIndex={undefined}
          renderItem={({ item: ep }) => {
            const h = history.find((x) => x.key === `episode:${ep.id}`);
            const next = resume?.episode.id === ep.id && resume.mode !== 'start';
            const im = ep.image || main.backdrop || main.poster;
            const desc = epPlots[ep.id] ?? ep.plot;
            return (
              <Focusable onPress={() => playEpisode(ep)} style={[styles.epCard, next && styles.epCardNext]} focusedStyle={styles.epCardFocused}>
                <View style={styles.epThumb}>
                  {im ? <Image source={{ uri: im }} style={[StyleSheet.absoluteFill, !ep.image && { opacity: 0.6 }]} contentFit="cover" cachePolicy="memory-disk" /> : null}
                  <View style={styles.epNum}>
                    <Text style={[body(isTV ? 12 : 10, 800), { color: '#fff' }]}>E{ep.episode}</Text>
                  </View>
                  {h && h.duration ? <ProgressBar value={h.position / h.duration} height={4} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 }} /> : null}
                </View>
                <Text style={[body(isTV ? 15.5 : 13, 700), { color: '#fff', marginTop: s(10) }]} numberOfLines={1}>
                  {ep.episode}. {epTitle(ep)}
                </Text>
                {ep.duration ? <Text style={[body(isTV ? 12.5 : 11, 600), { color: white(0.55), marginTop: 2 }]}>{ep.duration}</Text> : null}
                {desc ? (
                  <Text style={[body(isTV ? 12.5 : 11.5), { color: white(0.6), marginTop: 4 }]} numberOfLines={2}>
                    {desc}
                  </Text>
                ) : null}
              </Focusable>
            );
          }}
        />
      ) : null}

      <View style={{ paddingHorizontal: layout.padX }}>
        <CastRow cast={castNames.length ? castNames.map((name) => ({ name })) : undefined} />
        <SimilarRow cat={catalog} item={main} replace />
      </View>
    </ScrollView>
  );
}

function RoundIcon({ name, onPress, active, label }: { name: IconName; onPress: () => void; active?: boolean; label: string }) {
  return (
    <Focusable onPress={onPress} style={styles.round} focusedStyle={styles.roundFocused} accessibilityLabel={label}>
      {(focused) => <Icon name={name} size={s(isTV ? 22 : 18)} color={focused ? colors.onPrimary : active ? colors.live : '#fff'} />}
    </Focusable>
  );
}

const styles = StyleSheet.create({
  back: { backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: white(0.15) },
  topTag: { position: 'absolute', right: layout.padX, color: white(0.8), maxWidth: '45%' },
  heroBody: { position: 'absolute', left: layout.padX, width: isTV ? '52%' : undefined, right: isTV ? undefined : layout.padX },
  bigTitle: { color: '#fff', marginTop: s(10), letterSpacing: -1, textShadowColor: black(0.5), textShadowRadius: 12 },
  heroPlot: { color: white(0.9), marginTop: s(14), lineHeight: s(isTV ? 26 : 19) },
  actions: { flexDirection: 'row', alignItems: 'flex-start', gap: s(isTV ? 22 : 12), marginTop: s(isTV ? 26 : 18) },
  playBtn: { flexDirection: 'row', alignItems: 'center', gap: s(10), backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: s(isTV ? 32 : 22), height: s(isTV ? 62 : 46), borderWidth: 3, borderColor: 'transparent' },
  playBtnFocused: { backgroundColor: colors.primary, borderColor: '#fff' },
  round: { width: s(isTV ? 62 : 46), height: s(isTV ? 62 : 46), borderRadius: 999, backgroundColor: white(0.14), alignItems: 'center', justifyContent: 'center', borderWidth: isTV ? 3 : 0, borderColor: 'transparent' },
  roundFocused: { backgroundColor: colors.primary, borderColor: '#fff' },
  castLine: { position: 'absolute', right: layout.padX, bottom: s(150), color: white(0.85), maxWidth: s(360), textAlign: 'right' },
  seasonBar: { position: 'absolute', left: 0, right: 0, bottom: s(isTV ? 34 : 20), flexGrow: 0 },
  seasonPill: { paddingHorizontal: s(isTV ? 22 : 16), height: s(isTV ? 48 : 38), borderRadius: s(12), backgroundColor: white(0.12), justifyContent: 'center', borderWidth: isTV ? 3 : 0, borderColor: 'transparent' },
  seasonPillActive: { backgroundColor: primary(0.35) },
  seasonPillFocused: { backgroundColor: colors.primary, borderColor: '#fff' },
  epCard: { width: s(isTV ? 340 : 240), padding: s(isTV ? 10 : 6), borderRadius: s(16), borderWidth: isTV ? 3 : 1, borderColor: 'transparent' },
  epCardNext: { borderColor: primary(0.6), backgroundColor: primary(0.08) },
  epCardFocused: { borderColor: '#fff', backgroundColor: white(0.08) },
  epThumb: { width: '100%', aspectRatio: 16 / 9, borderRadius: s(12), overflow: 'hidden', backgroundColor: white(0.06) },
  epNum: { position: 'absolute', top: 8, left: 8, backgroundColor: black(0.7), borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },

  episode: { padding: s(14), borderRadius: s(22), backgroundColor: white(0.03), borderWidth: 1, borderColor: white(0.06) },
  episodeNext: { backgroundColor: primary(0.07), borderColor: primary(0.4) },
  episodeFocused: { borderColor: colors.primary, backgroundColor: white(0.06) },
  thumb: { width: s(isTV ? 208 : 136), height: s(isTV ? 117 : 77), borderRadius: s(14), overflow: 'hidden', backgroundColor: white(0.06) },
  epBadge: { position: 'absolute', top: 6, right: 6, backgroundColor: black(0.8), borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
});
