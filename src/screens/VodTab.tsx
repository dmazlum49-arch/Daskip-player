import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';
import { Chip, Empty, Hero, PosterCard, SectionHeader } from '../components/ui';
import type { Movie, Series } from '../lib/types';
import { useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { isTV, layout, s } from '../theme';
import { BOTTOM_PAD, pickFeatured } from './HomeTab';

type Sort = 'popular' | 'new' | 'az' | 'rating';
const SORT_LABEL: Record<Sort, string> = { popular: 'Beliebt', new: 'Neueste', az: 'A–Z', rating: 'Bewertung' };

export function useGrid() {
  const { width } = useWindowDimensions();
  const gap = s(14);
  const usable = width - layout.padX * 2;
  const columns = Math.max(3, Math.floor((usable + gap) / (layout.posterW + gap)));
  const itemW = Math.floor((usable - gap * (columns - 1)) / columns);
  return { columns, itemW, gap };
}

export function VodTab({ kind, initialCategory }: { kind: 'movie' | 'series'; initialCategory?: string }) {
  const { catalog, movieStream } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const [category, setCategory] = useState<string | null>(initialCategory ?? null);
  const [sort, setSort] = useState<Sort>('popular');
  const { columns, itemW, gap } = useGrid();

  const all = (kind === 'movie' ? cat.movies : cat.series) as (Movie | Series)[];
  const categories = kind === 'movie' ? cat.categories.movie : cat.categories.series;

  const items = useMemo(() => {
    let list = category ? ((cat.byCategory.get(`${kind}:${category}`) ?? []) as (Movie | Series)[]) : all;
    if (sort === 'popular') list = [...list].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    else if (sort === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'rating') list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    return list;
  }, [cat, kind, category, sort, all]);

  const featured = useMemo(() => pickFeatured(items), [items]);

  const rows = useMemo(() => {
    const out: (Movie | Series)[][] = [];
    for (let i = 0; i < items.length; i += columns) out.push(items.slice(i, i + columns));
    return out;
  }, [items, columns]);

  const open = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const nextSort = () => setSort((v) => (v === 'popular' ? 'new' : v === 'new' ? 'az' : v === 'az' ? 'rating' : 'popular'));
  const catName = category ? categories.find((c) => c.id === category)?.name : undefined;

  const header = (
    <View>
      {featured && !isTV ? (
        <Hero
          image={('backdrop' in featured && featured.backdrop) || featured.poster}
          title={featured.name}
          meta={featured.year ? String(featured.year) : undefined}
          onPlay={() => {
            if (featured.kind === 'movie')
              openPlayer(router, {
                request: movieStream(featured),
                history: { kind: 'movie', itemId: featured.id, title: featured.name, image: featured.poster },
              });
            else open(featured);
          }}
          onInfo={() => open(featured)}
        />
      ) : (
        <View style={{ height: isTV ? s(8) : 100 }} />
      )}
      <FlatList
        horizontal
        data={[{ id: null as string | null, name: 'Alle', count: all.length }, ...categories]}
        keyExtractor={(c) => c.id ?? 'all'}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingVertical: 12 }}
        renderItem={({ item }) => <Chip label={item.name} count={item.count} selected={category === item.id} onPress={() => setCategory(item.id)} />}
        initialNumToRender={12}
      />
      <View style={{ marginTop: 8 }}>
        <SectionHeader
          title={`${catName ?? (kind === 'movie' ? 'Alle Filme' : 'Alle Serien')} (${items.length})`}
          action={`Sortierung: ${SORT_LABEL[sort]}`}
          onAction={nextSort}
        />
      </View>
    </View>
  );

  return (
    <FlashList
      data={rows}
      keyExtractor={(r, i) => `${r[0]?.id ?? 'e'}-${i}`}
      ListHeaderComponent={header}
      ListEmptyComponent={<Empty title="Hier ist noch nichts" />}
      contentContainerStyle={{ paddingBottom: BOTTOM_PAD }}
      renderItem={({ item: row }) => (
        <View style={{ flexDirection: 'row', gap, paddingHorizontal: layout.padX, marginBottom: s(18) }}>
          {row.map((i) => (
            <PosterCard key={i.id} item={i} width={itemW} onPress={() => open(i)} />
          ))}
        </View>
      )}
    />
  );
}

