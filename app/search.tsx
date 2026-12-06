import { useRouter } from 'expo-router';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/Icon';
import { Empty, IconButton, LiveRow, PosterRow } from '../src/components/ui';
import { dedupeKey } from '../src/lib/clean';
import type { LiveChannel, Movie, Series } from '../src/lib/types';
import { useApp } from '../src/state/AppContext';
import { openPlayer } from '../src/state/player';
import { body, colors, display, isTV, layout, primary, s, white } from '../src/theme';

const PER_GROUP = 30;

export default function SearchScreen() {
  const { catalog, liveStream } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const q = useDeferredValue(query);

  // Title or genre/category, substring, case-insensitive; 30 per group (web: Search.jsx)
  const results = useMemo(() => {
    const term = dedupeKey(q);
    const out = { live: [] as LiveChannel[], movies: [] as Movie[], series: [] as Series[] };
    if (!catalog || term.length < 2) return out;
    const catHit = (id: string) => dedupeKey(id).includes(term);
    for (const c of catalog.live) {
      if (dedupeKey(c.name).includes(term) || catHit(c.categoryId)) out.live.push(c);
      if (out.live.length >= PER_GROUP) break;
    }
    for (const m of catalog.moviesByScore) {
      if (dedupeKey(m.name).includes(term) || catHit(m.categoryId)) out.movies.push(m);
      if (out.movies.length >= PER_GROUP) break;
    }
    for (const x of catalog.seriesByScore) {
      if (dedupeKey(x.name).includes(term) || catHit(x.categoryId)) out.series.push(x);
      if (out.series.length >= PER_GROUP) break;
    }
    return out;
  }, [catalog, q]);

  const open = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const total = results.live.length + results.movies.length + results.series.length;
  const searching = q.trim().length >= 2;

  return (
    <View style={{ flex: 1, paddingTop: isTV ? s(30) : insets.top + 8 }}>
      <View style={styles.bar}>
        {!isTV ? <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Zurück" /> : null}
        <View style={[styles.box, focused && styles.boxFocused]}>
          <Icon name="search" size={s(18)} color={white(0.45)} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Filme, Serien oder Sender suchen"
            placeholderTextColor={white(0.3)}
            style={[body(16), styles.input]}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query ? <IconButton name="close" size={14} onPress={() => setQuery('')} accessibilityLabel="Leeren" /> : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {!searching ? (
          <Empty icon="search" title="Suche" text="Suche nach Filmen, Serien oder Sendern." />
        ) : total === 0 ? (
          <Empty icon="search" title="Nichts gefunden" text={`Keine Treffer für „${q}“.`} />
        ) : (
          <>
            <Text style={[body(13), { color: colors.muted, paddingHorizontal: layout.padX, marginTop: 8 }]}>
              <Text style={[display(13, 600), { color: '#fff' }]}>{total}</Text> Treffer
            </Text>
            <LiveRow
              title="Live-TV"
              channels={results.live}
              onPress={(c) =>
                openPlayer(router, {
                  request: liveStream(c),
                  channels: results.live,
                  channelIndex: results.live.indexOf(c),
                  history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
                })
              }
            />
            <PosterRow title="Filme" items={results.movies} onPress={open} />
            <PosterRow title="Serien" items={results.series} onPress={open} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: layout.padX - 6, marginBottom: 6 },
  box: {
    flex: 1,
    maxWidth: s(720),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: s(52),
    borderRadius: s(18),
    backgroundColor: white(0.04),
    borderWidth: 1.5,
    borderColor: white(0.1),
    paddingLeft: 16,
  },
  boxFocused: { borderColor: primary(0.6) },
  input: { flex: 1, color: '#fff', height: '100%' },
});
