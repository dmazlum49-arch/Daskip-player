import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { ChannelRow, Chip, Empty, IconButton } from '../components/ui';
import { dedupeKey } from '../lib/clean';
import type { LiveChannel } from '../lib/types';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { colors, font, isTV, layout, radius, s } from '../theme';
import { BOTTOM_PAD } from './HomeTab';

type Filter = { type: 'all' } | { type: 'fav' } | { type: 'recent' } | { type: 'cat'; id: string };

export function LiveTab() {
  const { catalog, favorites, history, liveStream } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>({ type: 'all' });
  const [query, setQuery] = useState('');
  const [sortAZ, setSortAZ] = useState(false);

  const channels = useMemo(() => {
    let list: LiveChannel[];
    if (filter.type === 'fav') list = cat.live.filter((c) => favorites.has(favKey(c)));
    else if (filter.type === 'recent')
      list = history
        .filter((h) => h.kind === 'live')
        .map((h) => cat.liveById.get(h.itemId))
        .filter(Boolean) as LiveChannel[];
    else if (filter.type === 'cat') list = (cat.byCategory.get(`live:${filter.id}`) ?? []) as LiveChannel[];
    else list = cat.live;
    const q = dedupeKey(query);
    if (q.length >= 2) list = list.filter((c) => dedupeKey(c.name).includes(q));
    if (sortAZ) list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [cat, filter, favorites, history, query, sortAZ]);

  const chips = useMemo(
    () => [
      { key: 'all', label: 'Alle', count: cat.live.length, f: { type: 'all' } as Filter },
      { key: 'fav', label: 'Favoriten', count: cat.live.filter((c) => favorites.has(favKey(c))).length, f: { type: 'fav' } as Filter },
      { key: 'recent', label: 'Zuletzt', count: history.filter((h) => h.kind === 'live').length, f: { type: 'recent' } as Filter },
      ...cat.categories.live.map((c) => ({ key: c.id, label: c.name, count: c.count, f: { type: 'cat', id: c.id } as Filter })),
    ],
    [cat, favorites, history]
  );

  const isSelected = (f: Filter) => f.type === filter.type && (f.type !== 'cat' || (filter.type === 'cat' && filter.id === f.id));

  const play = (c: LiveChannel) =>
    openPlayer(router, {
      request: liveStream(c),
      channels,
      channelIndex: channels.indexOf(c),
      history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
    });

  return (
    <View style={{ flex: 1, paddingTop: isTV ? s(8) : insets.top + 60 }}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>
          Senderliste <Text style={{ color: colors.textFaint }}>({channels.length})</Text>
        </Text>
      </View>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Icon name="search" size={s(18)} color={colors.textDim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Sender suchen …"
            placeholderTextColor={colors.textFaint}
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query ? <IconButton name="close" size={16} onPress={() => setQuery('')} /> : null}
        </View>
        <IconButton name={sortAZ ? 'list' : 'sort'} active={sortAZ} onPress={() => setSortAZ((v) => !v)} />
      </View>
      <View>
        <FlatList
          horizontal
          data={chips}
          keyExtractor={(c) => c.key}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingVertical: 10 }}
          renderItem={({ item }) => <Chip label={item.label} count={item.count} selected={isSelected(item.f)} onPress={() => setFilter(item.f)} />}
          initialNumToRender={12}
        />
      </View>
      {channels.length ? (
        <FlashList
          data={channels}
          keyExtractor={(c) => c.id}
          renderItem={({ item, index }) => <ChannelRow ch={item} index={filter.type === 'all' && !query && !sortAZ ? index : undefined} onPress={() => play(item)} />}
          contentContainerStyle={{ paddingBottom: BOTTOM_PAD }}
          ItemSeparatorComponent={() => <View style={{ height: 4 }} />}
        />
      ) : (
        <Empty
          title={filter.type === 'fav' ? 'Noch keine Favoriten' : 'Keine Sender gefunden'}
          text={filter.type === 'fav' ? 'Tippe auf das Herz neben einem Sender, um ihn hier zu speichern.' : undefined}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { paddingHorizontal: layout.padX, marginBottom: 12 },
  title: { color: colors.text, fontSize: font.h1, fontWeight: '800' },
  searchRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: layout.padX, gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 14,
    height: s(48),
  },
  searchInput: { flex: 1, color: colors.text, fontSize: font.body, height: '100%' },
});
