import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { personInfo, translateTexts, type PersonInfo } from '../../src/b44/extras';
import { BlockTitle } from '../../src/components/DetailSections';
import { Icon } from '../../src/components/Icon';
import { IconButton, PosterRow } from '../../src/components/ui';
import { dedupeKey } from '../../src/lib/clean';
import type { Movie, Series } from '../../src/lib/types';
import { useApp } from '../../src/state/AppContext';
import { body, colors, display, isTV, layout, s, white } from '../../src/theme';

const fmtDate = (v?: string) => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : v;
};

export default function PersonScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { catalog } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<PersonInfo | null>(null);
  const [bio, setBio] = useState<string | undefined>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    personInfo(String(name))
      .then((d) => {
        if (!alive) return;
        setData(d);
        const b = d.person?.bio || d.person?.description;
        setBio(b);
        if (b) translateTexts('de', [b]).then(([t]) => alive && setBio(t));
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [name]);

  // Films of this person that are in the catalog
  const inCatalog = useMemo(() => {
    if (!catalog || !data?.filmography?.length) return [] as (Movie | Series)[];
    const wanted = new Map(data.filmography.map((f) => [dedupeKey(f.title), f.year]));
    const out: (Movie | Series)[] = [];
    const seen = new Set<string>();
    for (const item of [...catalog.moviesByScore, ...catalog.seriesByScore] as (Movie | Series)[]) {
      const k = dedupeKey(item.name);
      if (!wanted.has(k) || seen.has(k)) continue;
      const y = wanted.get(k);
      if (y && item.year && Math.abs(y - item.year) > 1) continue;
      seen.add(k);
      out.push(item);
      if (out.length >= 20) break;
    }
    return out;
  }, [catalog, data]);

  const p = data?.person;
  const others = (data?.filmography ?? []).filter((f) => !inCatalog.some((i) => dedupeKey(i.name) === dedupeKey(f.title))).slice(0, 20);
  const photo = s(isTV ? 200 : 120);

  return (
    <ScrollView contentContainerStyle={{ paddingTop: isTV ? s(40) : insets.top + 8, paddingBottom: 60 }}>
      {!isTV ? (
        <View style={{ paddingHorizontal: 12 }}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Zurück" />
        </View>
      ) : null}
      <View style={[styles.head, isTV && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        <View style={[styles.photo, { width: photo, height: photo, borderRadius: photo / 2 }]}>
          {p?.image ? <Image source={{ uri: p.image }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="user" size={photo * 0.4} color={white(0.3)} />}
        </View>
        <View style={{ flex: 1, alignItems: isTV ? 'flex-start' : 'center' }}>
          <Text style={[display(isTV ? 40 : 26, 700), { color: '#fff', textAlign: isTV ? 'left' : 'center', marginTop: isTV ? 0 : 16 }]}>{p?.name ?? String(name)}</Text>
          {p?.description ? <Text style={[body(13.5), { color: colors.muted, marginTop: 6, textAlign: isTV ? 'left' : 'center' }]}>{p.description}</Text> : null}
          {p?.birthDate || p?.birthPlace ? (
            <Text style={[body(12.5), { color: white(0.45), marginTop: 6, textAlign: isTV ? 'left' : 'center' }]}>
              {[p.birthDate ? `* ${fmtDate(p.birthDate)}` : null, p.birthPlace].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
      </View>

      {!data && !error ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : null}
      {error ? <Text style={[body(13.5), { color: colors.muted, textAlign: 'center', marginTop: 30 }]}>Zu dieser Person wurden keine Informationen gefunden.</Text> : null}

      {bio ? (
        <View style={{ paddingHorizontal: layout.padX }}>
          <BlockTitle>Biografie</BlockTitle>
          <Text style={[body(14), { color: white(0.7), lineHeight: s(14) * 1.55 }]}>{bio}</Text>
        </View>
      ) : null}

      <PosterRow title="In deiner Playlist" items={inCatalog} onPress={(i) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`)} />

      {others.length ? (
        <View style={{ paddingHorizontal: layout.padX }}>
          <BlockTitle>Weitere Filme und Serien</BlockTitle>
          {others.map((f, i) => (
            <View key={`${f.title}-${i}`} style={styles.filmRow}>
              <Text style={[body(13.5, 600), { color: white(0.85), flex: 1 }]} numberOfLines={1}>
                {f.title}
                {f.character ? <Text style={{ color: white(0.4), fontFamily: 'Manrope_400Regular' }}>{`  als ${f.character}`}</Text> : null}
              </Text>
              {f.year ? <Text style={[body(12.5), { color: white(0.4) }]}>{f.year}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', paddingHorizontal: layout.padX, gap: s(28), marginTop: 10 },
  photo: { backgroundColor: white(0.06), borderWidth: 1, borderColor: white(0.1), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  filmRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: white(0.08) },
});
