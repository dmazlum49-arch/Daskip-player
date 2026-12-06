import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Chip, Empty, Hero, IconButton, PosterCard, TrendRow } from '../components/ui';
import { dedupeKey } from '../lib/clean';
import type { Movie, Series } from '../lib/types';
import { useI18n } from '../i18n';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { body, colors, display, isTV, layout, radius, s, white } from '../theme';
import { BOTTOM_PAD, byScore } from './HomeTab';

type Sort = 'popular' | 'new' | 'az' | 'year';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'popular', label: 'sort.popular' },
  { key: 'new', label: 'sort.new' },
  { key: 'az', label: 'sort.az' },
  { key: 'year', label: 'sort.year' },
];
const PAGE = 60;

export function useGrid() {
  const { width } = useWindowDimensions();
  const gap = s(isTV ? 20 : 14);
  const usable = width - layout.padX * 2;
  const minW = isTV ? s(208) : 104;
  const columns = Math.max(3, Math.floor((usable + gap) / (minW + gap)));
  const itemW = Math.floor((usable - gap * (columns - 1)) / columns);
  return { columns, itemW, gap };
}

export function VodTab({ kind, initialCategory }: { kind: 'movie' | 'series'; initialCategory?: string }) {
  const { catalog, movieStream } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const { t, fmt } = useI18n();
  const [category, setCategory] = useState<string | null>(initialCategory ?? null);
  const [sort, setSort] = useState<Sort>('popular');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [showGenres, setShowGenres] = useState(false);
  const q = useDeferredValue(query);
  const { columns, itemW, gap } = useGrid();

  const newest = (kind === 'movie' ? cat.movies : cat.series) as (Movie | Series)[];
  const popular = (kind === 'movie' ? cat.moviesByScore : cat.seriesByScore) as (Movie | Series)[];
  const categories = kind === 'movie' ? cat.categories.movie : cat.categories.series;
  const label = kind === 'movie' ? t('movies.title') : t('series.title');

  // Spotlight: the 30 newest titles with an image, top 5 by score. Trend: next best 10, different titles.
  const { spotlight, trend } = useMemo(() => {
    const withImg = newest.filter((x) => x.backdrop || x.poster);
    const spot = byScore(withImg.slice(0, 30)).slice(0, 5);
    const used = new Set(spot.map((x) => dedupeKey(x.name)));
    const yearMin = new Date().getFullYear() - 5;
    const pool = popular.slice(0, 400).filter((x) => x.poster);
    const recentFirst = [...pool.filter((x) => (x.year ?? 0) >= yearMin), ...pool.filter((x) => (x.year ?? 0) < yearMin)];
    const t: (Movie | Series)[] = [];
    for (const x of recentFirst) {
      const k = dedupeKey(x.name);
      if (used.has(k)) continue;
      used.add(k);
      t.push(x);
      if (t.length >= 10) break;
    }
    return { spotlight: spot, trend: t };
  }, [newest, popular]);

  const items = useMemo(() => {
    let list: (Movie | Series)[] =
      category !== null ? ((cat.byCategory.get(`${kind}:${category}`) ?? []) as (Movie | Series)[]) : sort === 'popular' ? popular : newest;
    const term = dedupeKey(q);
    if (term.length >= 2) list = list.filter((x) => dedupeKey(x.name).includes(term));
    if (category !== null || term.length >= 2 || sort !== 'popular') {
      if (sort === 'popular') list = byScore(list);
      else if (sort === 'new') list = [...list].sort((a, b) => (b.added ?? 0) - (a.added ?? 0));
      else if (sort === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'de'));
      else list = [...list].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    }
    return list;
  }, [cat, kind, category, sort, q, popular, newest]);

  const shown = items.slice(0, limit);
  const rows = useMemo(() => {
    const out: (Movie | Series)[][] = [];
    for (let i = 0; i < shown.length; i += columns) out.push(shown.slice(i, i + columns));
    return out;
  }, [shown, columns]);

  const open = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const catName = category !== null ? categories.find((c) => c.id === category)?.name : null;

  const header = (
    <View>
      <Hero
        items={spotlight.map((f) => ({ key: favKey(f), image: f.backdrop || f.poster, title: f.name, year: f.year }))}
        onPlay={(i) => {
          const f = spotlight[i];
          if (!f) return;
          if (f.kind === 'movie') openPlayer(router, { request: movieStream(f), history: { kind: 'movie', itemId: f.id, title: f.name, image: f.poster } });
          else open(f);
        }}
        onInfo={(i) => spotlight[i] && open(spotlight[i])}
        hasTVPreferredFocus
      />
      <View style={{ marginTop: spotlight.length ? -s(40) : 0 }}>
        <TrendRow items={trend} onPress={open} />
      </View>

      <View style={{ paddingHorizontal: layout.padX, marginTop: s(28) }}>
        <Text style={[display(isTV ? 36 : 28, 700), { color: '#fff', letterSpacing: -0.6 }]}>{catName ?? label}</Text>
        <Text style={[body(13.5), { color: colors.muted, marginTop: 4 }]}>{t('library.titles', { n: fmt(items.length) })}</Text>
        <View style={styles.filterRow}>
          <View style={styles.search}>
            <Icon name="search" size={s(16)} color={white(0.4)} />
            <TextInput
              value={query}
              onChangeText={(v) => {
                setQuery(v);
                setLimit(PAGE);
              }}
              placeholder={t('library.searchIn', { label })}
              placeholderTextColor={white(0.3)}
              style={[body(14), styles.searchInput]}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {query ? <IconButton name="close" size={14} onPress={() => setQuery('')} /> : null}
          </View>
        </View>
      </View>
      <FlatList
        horizontal
        data={SORTS}
        keyExtractor={(x) => x.key}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingVertical: 12 }}
        ListFooterComponent={
          <View style={{ marginLeft: 8 }}>
            <Chip label={catName ? `${t('library.genre')}: ${catName}` : t('library.genre')} icon="grid" selected={category !== null || showGenres} onPress={() => setShowGenres((v) => !v)} />
          </View>
        }
        renderItem={({ item }) => (
          <Chip
            label={t(item.label)}
            selected={sort === item.key}
            onPress={() => {
              setSort(item.key);
              setLimit(PAGE);
            }}
          />
        )}
      />
      {showGenres ? (
        <FlatList
          horizontal
          data={[{ id: null as string | null, name: t('common.all'), count: newest.length }, ...categories]}
          keyExtractor={(c) => c.id ?? '__all'}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingBottom: 12 }}
          renderItem={({ item }) => (
            <Chip
              label={item.name}
              count={item.count}
              selected={category === item.id}
              onPress={() => {
                setCategory(item.id);
                setLimit(PAGE);
              }}
            />
          )}
          initialNumToRender={12}
        />
      ) : null}
    </View>
  );

  return (
    <FlashList
      data={rows}
      keyExtractor={(r, i) => `${r[0]?.id ?? 'e'}-${i}`}
      ListHeaderComponent={header}
      ListEmptyComponent={<Empty title={q ? t('search.noResults', { q }) : t('library.empty')} />}
      ListFooterComponent={
        items.length > limit ? (
          <View style={{ alignItems: 'center', paddingVertical: 20 }}>
            <Button label={`${t('common.more')} (${fmt(items.length - limit)})`} variant="secondary" onPress={() => setLimit((l) => l + PAGE)} />
          </View>
        ) : null
      }
      contentContainerStyle={{ paddingBottom: BOTTOM_PAD }}
      onEndReached={() => items.length > limit && setLimit((l) => l + PAGE)}
      onEndReachedThreshold={0.6}
      renderItem={({ item: row }) => (
        <View style={{ flexDirection: 'row', gap, paddingHorizontal: layout.padX, marginBottom: s(20) }}>
          {row.map((i) => (
            <PosterCard key={i.id} item={i} width={itemW} onPress={() => open(i)} />
          ))}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  search: {
    flex: 1,
    maxWidth: s(416),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: s(46),
    borderRadius: radius.md,
    backgroundColor: white(0.04),
    borderWidth: 1,
    borderColor: white(0.1),
    paddingLeft: 14,
  },
  searchInput: { flex: 1, color: '#fff', height: '100%' },
});
