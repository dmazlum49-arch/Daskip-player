import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { findTrailer, trailerSource, translateTexts, type TrailerSource } from '../../src/b44/extras';
import { DetailLayout } from '../../src/components/Detail';
import { CastRow, FactsList, GenrePills, SimilarRow } from '../../src/components/DetailSections';
import { Trailer, trailersSupported, type TrailerHandle } from '../../src/components/Trailer';
import { Button, Chip, cleanGenre, Empty, Focusable, IconButton, ProgressBar } from '../../src/components/ui';
import type { Movie, MovieInfo } from '../../src/lib/types';
import { useI18n } from '../../src/i18n';
import { favKey, useApp } from '../../src/state/AppContext';
import { openPlayer } from '../../src/state/player';
import { body, colors, s, white } from '../../src/theme';

const fmtClock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
};

export default function MovieScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { catalog, getMovieInfo, movieStream, favorites, toggleFavorite, history, refresh } = useApp();
  const router = useRouter();
  const { t } = useI18n();
  const base = catalog?.movieById.get(String(id));
  const main = useMemo(() => catalog?.movies.find((m) => m.id === base?.id || m.alternates?.some((a) => a.id === base?.id)) ?? base, [catalog, base]);
  const versions = useMemo(() => (main ? [main, ...(main.alternates ?? [])] : []), [main]);
  const [version, setVersion] = useState<Movie | undefined>(base);
  const [info, setInfo] = useState<MovieInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [plot, setPlot] = useState<string | undefined>();
  const [trailer, setTrailer] = useState<TrailerSource | null>(null);
  const [muted, setMuted] = useState(true);
  const trailerRef = useRef<TrailerHandle>(null);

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

  // Plot in the app language
  useEffect(() => {
    const p = info?.plot;
    setPlot(p);
    if (!p) return;
    let alive = true;
    translateTexts('de', [p]).then(([t]) => alive && setPlot(t));
    return () => {
      alive = false;
    };
  }, [info?.plot]);

  // Trailer: from the provider info, otherwise looked up by title
  useEffect(() => {
    if (!main || !info || !trailersSupported) return;
    let alive = true;
    const own = trailerSource(info.trailer);
    if (own) setTrailer(own);
    else findTrailer({ title: main.name, year: main.year, kind: 'movie', originalTitle: info.originalTitle }).then((t) => alive && setTrailer(t));
    return () => {
      alive = false;
    };
  }, [main, info]);

  if (!catalog || !main || !version) return <Empty title="Film nicht gefunden" />;

  const progress = history.find((h) => h.key === `movie:${version.id}`);
  const started = progress && progress.position > 10 && (!progress.duration || progress.position / progress.duration < 0.95);
  const fav = favorites.has(favKey(main));
  const play = (fromStart = false) =>
    openPlayer(router, {
      request: movieStream(version),
      startAt: !fromStart && started ? progress!.position : undefined,
      history: { kind: 'movie', itemId: version.id, title: version.name, image: version.poster },
    });

  const rating = info?.rating ?? main.rating;
  const genres = (info?.genre ? info.genre.split(/\s*,\s*/) : [cleanGenre(main.categoryId)]).filter(Boolean).slice(0, 4);
  const year = info?.year ?? main.year;
  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    trailerRef.current?.setMuted(next);
  };

  return (
    <DetailLayout
      backdrop={info?.backdrop ?? version.backdrop}
      poster={version.poster}
      badge={t('label.movie').toUpperCase()}
      title={main.name}
      originalTitle={info?.originalTitle}
      meta={[year?.toString(), info?.duration, info?.age ? `ab ${info.age}` : null, rating ? `★ ${rating.toFixed(1).replace('.', ',')}` : null, ...genres.slice(0, 2)]}
      plot={plot}
      heroOverlay={trailer ? <Trailer ref={trailerRef} source={trailer} onError={() => setTrailer(null)} /> : null}
      heroAction={trailer ? <IconButton name={muted ? 'volumeOff' : 'volume'} variant="filled" onPress={toggleSound} accessibilityLabel={muted ? 'Ton an' : 'Ton aus'} /> : null}
    >
      {loading && !info ? <ActivityIndicator color={colors.primary} style={{ marginTop: 16, alignSelf: 'flex-start' }} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 24, alignItems: 'center' }}>
        <Button
          label={started ? t('detail.resumeAt', { t: fmtClock(progress!.position) }) : t('detail.play')}
          icon="play"
          onPress={() => play(false)}
          hasTVPreferredFocus
          disabled={!version.url}
        />
        {started ? <IconButton name="refresh" variant="filled" onPress={() => play(true)} accessibilityLabel={t('detail.restart')} /> : null}
        {trailer ? <IconButton name={muted ? 'volumeOff' : 'volume'} variant="filled" onPress={toggleSound} accessibilityLabel="Trailer mit Ton" /> : null}
        <IconButton name={fav ? 'heartFilled' : 'heart'} active={fav} variant="filled" onPress={() => toggleFavorite(favKey(main))} accessibilityLabel={fav ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'} />
      </View>
      {started && progress!.duration ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <ProgressBar value={progress!.position / progress!.duration} style={{ width: s(240) }} />
          <Text style={[body(12, 600), { color: white(0.6) }]}>{t('detail.left', { n: Math.max(1, Math.round((progress!.duration - progress!.position) / 60)) })}</Text>
        </View>
      ) : null}
      {!version.url ? (
        <Focusable onPress={() => refresh().catch(() => {})} style={{ marginTop: 14 }}>
          <Text style={[body(13), { color: colors.warning }]}>
            {t('detail.noSource')} <Text style={{ textDecorationLine: 'underline' }}>{t('detail.updatePlaylist')}</Text>
          </Text>
        </Focusable>
      ) : null}

      {versions.length > 1 ? (
        <View style={{ marginTop: 22 }}>
          <Text style={[body(12), { color: white(0.45), marginBottom: 8 }]}>{t('detail.versions')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {versions.map((v, i) => (
              <Chip key={v.id} label={`${t('detail.version', { n: i + 1 })}${v.ext ? ` · ${v.ext.toUpperCase()}` : ''}`} selected={v.id === version.id} onPress={() => setVersion(v)} />
            ))}
          </View>
        </View>
      ) : null}

      <GenrePills genres={genres} />
      <CastRow cast={info?.castList} crew={info?.crew} />
      <FactsList
        facts={[
          [t('facts.country'), info?.country],
          [t('facts.released'), year ? String(year) : undefined],
          ['Laufzeit', info?.duration],
          ['Bewertung', rating ? `★ ${rating.toFixed(1).replace('.', ',')}` : undefined],
          ['Alter', info?.age ? `ab ${info.age}` : undefined],
          [t('roles.director'), info?.director],
        ]}
      />
      <SimilarRow cat={catalog} item={main} replace />
    </DetailLayout>
  );
}
