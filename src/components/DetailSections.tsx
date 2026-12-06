import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { castPhotos } from '../b44/extras';
import type { PreparedCatalog } from '../lib/catalog';
import type { CastMember, Movie, Series } from '../lib/types';
import { body, colors, display, isTV, layout, s, white } from '../theme';
import { useI18n } from '../i18n';
import { Focusable, PosterRow } from './ui';

export function GenrePills({ genres }: { genres: string[] }) {
  if (!genres.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 22 }}>
      {genres.map((g) => (
        <View key={g} style={styles.genre}>
          <Text style={[body(12, 600), { color: white(0.75) }]}>{g}</Text>
        </View>
      ))}
    </View>
  );
}

export function BlockTitle({ children }: { children: string }) {
  return <Text style={[display(isTV ? 18 : 15, 600), { color: '#fff', marginTop: 30, marginBottom: 12, letterSpacing: -0.3 }]}>{children}</Text>;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase();
}

export function CastRow({ cast, crew }: { cast?: CastMember[]; crew?: { role: string; names: string[] }[] }) {
  const router = useRouter();
  const { t } = useI18n();
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const list = (cast ?? []).slice(0, 20);
  useEffect(() => {
    if (!list.length) return;
    let alive = true;
    castPhotos(list.map((c) => c.name)).then((p) => alive && setPhotos(p));
    return () => {
      alive = false;
    };
  }, [list.map((c) => c.name).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!list.length && !crew?.length) return null;
  const size = s(isTV ? 72 : 64);
  return (
    <View>
      <BlockTitle>{t('detail.castCrew')}</BlockTitle>
      {list.length ? (
        <FlatList
          horizontal
          data={list}
          keyExtractor={(c, i) => `${c.name}-${i}`}
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -layout.padX }}
          contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 16, paddingVertical: 4 }}
          renderItem={({ item }) => (
            <Focusable onPress={() => router.push({ pathname: '/person/[name]', params: { name: item.name } })} style={{ width: size + 16, alignItems: 'center' }}>
              {(focused) => (
                <>
                  <View style={[styles.castPhoto, { width: size, height: size, borderRadius: size / 2 }, focused && { borderColor: colors.primary, borderWidth: 2 }]}>
                    {photos[item.name] ? (
                      <Image source={{ uri: photos[item.name] }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                    ) : (
                      <Text style={[display(16, 700), { color: white(0.4) }]}>{initials(item.name)}</Text>
                    )}
                  </View>
                  <Text style={[body(12, 600), { color: '#fff', marginTop: 8, textAlign: 'center' }]} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.role ? (
                    <Text style={[body(10.5), { color: white(0.45), textAlign: 'center' }]} numberOfLines={1}>
                      {item.role}
                    </Text>
                  ) : null}
                </>
              )}
            </Focusable>
          )}
        />
      ) : null}
      {crew?.length ? (
        <View style={{ marginTop: 14, gap: 6 }}>
          {crew.slice(0, 5).map((c) => (
            <Text key={c.role} style={[body(13), { color: white(0.85) }]}>
              <Text style={{ color: white(0.45) }}>{c.role}: </Text>
              {c.names.join(', ')}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function FactsList({ facts }: { facts: [string, string | undefined][] }) {
  const { t } = useI18n();
  const rows = facts.filter(([, v]) => v);
  if (!rows.length) return null;
  return (
    <View>
      <BlockTitle>{t('detail.facts')}</BlockTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 }}>
        {rows.map(([k, v]) => (
          <View key={k} style={{ width: '50%', paddingRight: 12 }}>
            <Text style={[body(11.5), { color: white(0.45) }]}>{k}</Text>
            <Text style={[body(13.5, 500), { color: white(0.85), marginTop: 2 }]} numberOfLines={2}>
              {v}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const REGIONAL = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]|^\s*[|[(]?\s*(AR|TR|KU|FA|IT|ES|PT|AL|SQ|EXYU|YU|RS|HR|BA|GR|RO|BG)\s*[|\])]?\s*[-:|]/i;

/** "Das könnte dir auch gefallen" (web: similar.js) — genre overlap ×3 + same kind + year ±5, sorted by rating. */
export function similarTitles(cat: PreparedCatalog, item: Movie | Series, limit = 14): (Movie | Series)[] {
  const pool = [...cat.moviesByScore.slice(0, 20000), ...cat.seriesByScore.slice(0, 6000)] as (Movie | Series)[];
  const ownYear = item.year ?? 0;
  const scored: { c: Movie | Series; rating: number; relevance: number }[] = [];
  for (const c of pool) {
    if (c.id === item.id) continue;
    const overlap = c.categoryId === item.categoryId ? 1 : 0;
    const sameKind = c.kind === item.kind ? 1 : 0;
    const closeYear = ownYear && c.year && Math.abs(ownYear - c.year) <= 5 ? 1 : 0;
    const relevance = overlap * 3 + sameKind + closeYear;
    if (relevance > 1) scored.push({ c, rating: c.rating ?? 0, relevance });
  }
  scored.sort((a, b) => b.rating - a.rating || b.relevance - a.relevance || (b.c.year ?? 0) - (a.c.year ?? 0));
  return scored
    .slice(0, 80)
    .map((x) => x.c)
    .filter((c) => !REGIONAL.test(c.rawName || c.name))
    .slice(0, limit);
}

export function SimilarRow({ cat, item, replace }: { cat: PreparedCatalog; item: Movie | Series; replace?: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const [list, setList] = useState<(Movie | Series)[]>([]);
  useEffect(() => {
    // compute after the first paint, the pool can be large
    const t = setTimeout(() => setList(similarTitles(cat, item)), 60);
    return () => clearTimeout(t);
  }, [cat, item]);
  return (
    <View style={{ marginHorizontal: -layout.padX, marginTop: 14 }}>
      <PosterRow
        title={t('detail.similar')}
        items={list}
        onPress={(i) => {
          const path = i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`;
          if (replace) router.replace(path as any);
          else router.push(path as any);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  genre: { borderRadius: 999, borderWidth: 1, borderColor: white(0.1), backgroundColor: white(0.05), paddingHorizontal: 12, paddingVertical: 6 },
  castPhoto: { backgroundColor: white(0.06), borderWidth: 1, borderColor: white(0.08), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
