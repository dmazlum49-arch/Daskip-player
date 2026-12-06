import { useRouter } from 'expo-router';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/Icon';
import { ChannelRow, Empty, IconButton, PosterRow, SectionHeader } from '../src/components/ui';
import { search } from '../src/lib/catalog';
import type { Movie, Series } from '../src/lib/types';
import { useApp } from '../src/state/AppContext';
import { openPlayer } from '../src/state/player';
import { colors, font, isTV, layout, radius, s } from '../src/theme';

export default function SearchScreen() {
  const { catalog, liveStream } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);

  const results = useMemo(() => (catalog ? search(catalog, deferred) : null), [catalog, deferred]);
  const open = (i: Movie | Series) => router.push(i.kind === 'movie' ? `/movie/${i.id}` : `/series/${i.id}`);
  const total = results ? results.live.length + results.movies.length + results.series.length : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: isTV ? s(30) : insets.top + 8 }}>
      <View style={styles.bar}>
        {!isTV ? <IconButton name="back" onPress={() => router.back()} /> : null}
        <View style={styles.box}>
          <Icon name="search" size={s(18)} color={colors.textDim} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Filme, Serien oder Sender suchen"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query ? <IconButton name="close" size={16} onPress={() => setQuery('')} /> : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {deferred.trim().length < 2 ? (
          <Empty title="Suche" text="Gib mindestens zwei Buchstaben ein." />
        ) : total === 0 ? (
          <Empty title="Nichts gefunden" text={`Keine Treffer für „${deferred}“.`} />
        ) : (
          <>
            <PosterRow title={`Filme (${results!.movies.length})`} items={results!.movies} onPress={open} />
            <PosterRow title={`Serien (${results!.series.length})`} items={results!.series} onPress={open} />
            {results!.live.length ? (
              <View style={{ marginTop: 26 }}>
                <SectionHeader title={`Sender (${results!.live.length})`} />
                {results!.live.slice(0, 30).map((c) => (
                  <ChannelRow
                    key={c.id}
                    ch={c}
                    onPress={() =>
                      openPlayer(router, {
                        request: liveStream(c),
                        channels: results!.live,
                        channelIndex: results!.live.indexOf(c),
                        history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
                      })
                    }
                  />
                ))}
              </View>
            ) : null}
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 14,
    height: s(50),
  },
  input: { flex: 1, color: colors.text, fontFamily: 'Manrope_400Regular', fontSize: font.body + 1, height: '100%' },
});
