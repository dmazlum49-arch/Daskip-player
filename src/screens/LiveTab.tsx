import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Button, ChannelLogo, ChannelRow, Chip, Empty, Focusable, IconButton, LiveCard, SectionHeader } from '../components/ui';
import { dedupeKey } from '../lib/clean';
import type { LiveChannel } from '../lib/types';
import { useI18n } from '../i18n';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { body, colors, display, isTV, layout, primary, radius, s, white } from '../theme';
import { BOTTOM_PAD } from './HomeTab';

// Category groups, 1:1 from the web app (src/lib/liveGroups.js)
const GROUPS = [
  { key: 'sport', label: 'live.group.sport', match: /sport|fussball|fußball|football|soccer|tennis|nba|nfl|motorsport|formel|eurosport/i },
  { key: 'news', label: 'live.group.news', match: /news|nachrichten|info|politik|wirtschaft|wetter/i },
  { key: 'movies', label: 'live.group.movies', match: /film|kino|cinema|movie|vod/i },
  { key: 'series', label: 'live.group.series', match: /serie|series/i },
  { key: 'kids', label: 'live.group.kids', match: /kids|kinder|cartoon|animation|family|familie|junior/i },
];

type Filter = { type: 'all' } | { type: 'fav' } | { type: 'recent' } | { type: 'cat'; id: string };
type Order = 'nr' | 'az' | 'recent';
const ORDER_LABEL: Record<Order, string> = { nr: 'Nr.', az: 'A–Z', recent: 'Zuletzt' };

function LiveHeroCard({ ch, width, onPlay }: { ch: LiveChannel; width: number; onPlay: () => void }) {
  const { favorites, toggleFavorite, catalog } = useApp();
  const { t } = useI18n();
  const fav = favorites.has(favKey(ch));
  const cat = catalog?.categories.live.find((c) => c.id === ch.categoryId)?.name;
  return (
    <View style={[styles.heroCard, { width }]}>
      <View style={styles.heroStripes} />
      <View style={styles.heroLogo}>
        <ChannelLogo ch={ch} size={s(isTV ? 128 : 96)} framed={false} />
      </View>
      <View style={styles.heroBody}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.live }} />
          <Text style={[body(10, 700), { color: white(0.55), letterSpacing: 1.4 }]}>LIVE</Text>
        </View>
        <Text style={[display(isTV ? 36 : 22, 700), { color: '#fff', marginTop: 10, letterSpacing: -0.4 }]} numberOfLines={2}>
          {ch.name}
        </Text>
        <Text style={[body(12, 500), { color: white(0.45), marginTop: 6 }]} numberOfLines={1}>
          {[cat, ch.quality && ch.quality !== 'SD' ? ch.quality : null].filter(Boolean).join(' · ')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 }}>
          <Button label={t('live.watchNow')} icon="play" compact onPress={onPlay} />
          <IconButton name={fav ? 'heartFilled' : 'heart'} active={fav} variant="filled" onPress={() => toggleFavorite(favKey(ch))} />
        </View>
      </View>
    </View>
  );
}

export function LiveTab() {
  const { catalog, favorites, history, liveStream } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const { t, fmt } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [group, setGroup] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>({ type: 'all' });
  const [quality, setQuality] = useState<{ hd: boolean; uhd: boolean }>({ hd: false, uhd: false });
  const [order, setOrder] = useState<Order>('nr');
  const [grid, setGrid] = useState(false);
  const [query, setQuery] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);
  const q = useDeferredValue(query);
  const listRef = useRef<any>(null);

  const recentIds = useMemo(() => history.filter((h) => h.kind === 'live').map((h) => h.itemId), [history]);

  const heroChannels = useMemo(() => {
    const recent = recentIds.map((id) => cat.liveById.get(id)).filter(Boolean) as LiveChannel[];
    const rest = cat.live.slice(0, 20).filter((c) => !recentIds.includes(c.id));
    return [...recent, ...rest].slice(0, 7);
  }, [cat, recentIds]);

  const groups = useMemo(() => {
    const names = cat.categories.live.map((c) => c.id);
    return GROUPS.map((g) => {
      const cats = new Set(names.filter((n) => g.match.test(n)));
      let count = 0;
      if (cats.size) for (const c of cat.live) if (cats.has(c.categoryId)) count++;
      return { ...g, cats, count };
    }).filter((g) => g.cats.size > 0);
  }, [cat]);
  const activeGroup = groups.find((g) => g.key === group);

  const base = useMemo(() => (activeGroup ? cat.live.filter((c) => activeGroup.cats.has(c.categoryId)) : cat.live), [cat, activeGroup]);

  const nowLive = useMemo(() => base.slice(0, 18), [base]);

  const channels = useMemo(() => {
    let list: LiveChannel[];
    if (filter.type === 'fav') list = base.filter((c) => favorites.has(favKey(c)));
    else if (filter.type === 'recent') list = recentIds.map((id) => cat.liveById.get(id)).filter((c): c is LiveChannel => !!c && base.includes(c));
    else if (filter.type === 'cat') list = base.filter((c) => c.categoryId === filter.id);
    else list = base;
    if (quality.hd || quality.uhd) list = list.filter((c) => (quality.hd && (c.quality === 'HD' || c.quality === 'FHD')) || (quality.uhd && c.quality === '4K'));
    const term = dedupeKey(q);
    if (term.length >= 2) list = list.filter((c) => dedupeKey(c.name).includes(term) || dedupeKey(c.categoryId).includes(term));
    if (order === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'de'));
    else if (order === 'recent') {
      const rank = new Map(recentIds.map((id, i) => [id, i]));
      list = [...list].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
    }
    return list;
  }, [base, filter, favorites, recentIds, cat, quality, q, order]);

  const catChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of base) counts.set(c.categoryId, (counts.get(c.categoryId) ?? 0) + 1);
    return cat.categories.live
      .filter((c) => counts.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, count: counts.get(c.id)! }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [cat, base]);

  const play = (c: LiveChannel, list: LiveChannel[] = channels) =>
    openPlayer(router, {
      request: liveStream(c),
      channels: list,
      channelIndex: Math.max(0, list.indexOf(c)),
      history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
    });

  const heroW = width - layout.padX * 2;
  const onHeroScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setHeroIndex(Math.round(e.nativeEvent.contentOffset.x / (heroW + 12)));
  const isSel = (f: Filter) => f.type === filter.type && (f.type !== 'cat' || (filter.type === 'cat' && filter.id === f.id));
  const gridCols = Math.max(1, Math.floor((width - layout.padX * 2 + 16) / (layout.liveCardW + 16)));
  const gridRows = useMemo(() => {
    if (!grid) return [];
    const out: LiveChannel[][] = [];
    for (let i = 0; i < channels.length; i += gridCols) out.push(channels.slice(i, i + gridCols));
    return out;
  }, [grid, channels, gridCols]);

  const header = (
    <View style={{ paddingTop: isTV ? s(8) : insets.top + 64 }}>
      {heroChannels.length ? (
        <>
          <FlatList
            horizontal
            data={heroChannels}
            keyExtractor={(c) => c.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={heroW + 12}
            decelerationRate="fast"
            onMomentumScrollEnd={onHeroScroll}
            contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 12 }}
            renderItem={({ item }) => <LiveHeroCard ch={item} width={heroW} onPlay={() => play(item, heroChannels)} />}
          />
          <View style={styles.dots}>
            {heroChannels.map((c, i) => (
              <View key={c.id} style={[styles.dot, i === heroIndex && styles.dotActive]} />
            ))}
          </View>
        </>
      ) : null}

      {groups.length ? (
        <FlatList
          horizontal
          data={[{ key: null as string | null, label: t('common.all'), count: cat.live.length }, ...groups.map((g) => ({ key: g.key as string | null, label: t(g.label), count: g.count }))]}
          keyExtractor={(g) => g.key ?? '__all'}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingVertical: 16 }}
          renderItem={({ item }) => (
            <Chip
              label={item.label}
              count={item.count}
              selected={group === item.key}
              onPress={() => {
                setGroup(item.key);
                setFilter({ type: 'all' });
              }}
            />
          )}
        />
      ) : (
        <View style={{ height: 16 }} />
      )}

      <SectionHeader title={t('live.now')} action={t('live.showAll')} onAction={() => listRef.current?.scrollToIndex?.({ index: 0, animated: true })} />
      <FlatList
        horizontal
        data={nowLive}
        keyExtractor={(c) => c.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: layout.rowGap, paddingBottom: 16 }}
        renderItem={({ item }) => <NowTile ch={item} onPress={() => play(item, nowLive)} />}
        initialNumToRender={6}
      />

      <View style={styles.listHead}>
        <Text style={[display(isTV ? 22 : 20, 600), { color: '#fff' }]}>
          {t('live.senderList')} <Text style={{ color: white(0.3) }}>({fmt(channels.length)})</Text>
        </Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <IconButton name="list" active={!grid} variant="filled" onPress={() => setGrid(false)} />
          <IconButton name="grid" active={grid} variant="filled" onPress={() => setGrid(true)} />
        </View>
      </View>
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Icon name="search" size={s(16)} color={white(0.4)} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`${t('live.searchPlaceholder')} …`}
            placeholderTextColor={white(0.3)}
            style={[body(14), styles.searchInput]}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query ? <IconButton name="close" size={14} onPress={() => setQuery('')} /> : null}
        </View>
        <IconButton name="sort" variant="filled" onPress={() => setOrder((o) => (o === 'nr' ? 'az' : o === 'az' ? 'recent' : 'nr'))} accessibilityLabel={`Reihenfolge: ${ORDER_LABEL[order]}`} />
      </View>
      <FlatList
        horizontal
        data={[
          { key: 'all', label: t('common.all'), count: base.length, f: { type: 'all' } as Filter },
          { key: 'fav', label: t('nav.favorites'), count: base.filter((c) => favorites.has(favKey(c))).length, f: { type: 'fav' } as Filter },
          { key: 'recent', label: t('live.recent'), count: recentIds.length, f: { type: 'recent' } as Filter },
        ]}
        keyExtractor={(c) => c.key}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingTop: 12 }}
        renderItem={({ item }) => <Chip label={item.label} count={item.count} selected={isSel(item.f)} onPress={() => setFilter(item.f)} />}
        ListFooterComponent={
          <View style={{ flexDirection: 'row', gap: 8, marginLeft: 8 }}>
            <Chip label="HD" selected={quality.hd} onPress={() => setQuality((v) => ({ ...v, hd: !v.hd }))} />
            <Chip label="4K" selected={quality.uhd} onPress={() => setQuality((v) => ({ ...v, uhd: !v.uhd }))} />
            <Chip label={ORDER_LABEL[order]} icon="sort" onPress={() => setOrder((o) => (o === 'nr' ? 'az' : o === 'az' ? 'recent' : 'nr'))} />
          </View>
        }
      />
      <FlatList
        horizontal
        data={catChips}
        keyExtractor={(c) => c.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: 8, paddingVertical: 12 }}
        renderItem={({ item }) => <Chip label={item.name} count={item.count} selected={isSel({ type: 'cat', id: item.id })} onPress={() => setFilter({ type: 'cat', id: item.id })} />}
        initialNumToRender={10}
      />
    </View>
  );

  const empty = (
    <Empty
      icon="tv"
      title={filter.type === 'fav' ? t('fav.title') : t('live.none')}
      text={filter.type === 'fav' ? 'Tippe auf das Herz neben einem Sender, um ihn hier zu speichern.' : undefined}
      action="Filter zurücksetzen"
      onAction={() => {
        setFilter({ type: 'all' });
        setGroup(null);
        setQuality({ hd: false, uhd: false });
        setQuery('');
      }}
    />
  );

  if (grid) {
    return (
      <FlashList
        ref={listRef}
        data={gridRows}
        keyExtractor={(r, i) => `${r[0]?.id}-${i}`}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={{ paddingBottom: BOTTOM_PAD }}
        renderItem={({ item: row }) => (
          <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: layout.padX, marginBottom: 16 }}>
            {row.map((c) => (
              <LiveCard key={c.id} ch={c} onPress={() => play(c)} />
            ))}
          </View>
        )}
      />
    );
  }

  return (
    <FlashList
      ref={listRef}
      data={channels}
      keyExtractor={(c) => c.id}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item, index }) => <ChannelRow ch={item} index={order === 'nr' && filter.type === 'all' && !q ? index : undefined} onPress={() => play(item)} />}
      contentContainerStyle={{ paddingBottom: BOTTOM_PAD }}
      ItemSeparatorComponent={() => <View style={{ height: 4 }} />}
    />
  );
}

function NowTile({ ch, onPress }: { ch: LiveChannel; onPress: () => void }) {
  const { catalog } = useApp();
  const cat = catalog?.categories.live.find((c) => c.id === ch.categoryId)?.name ?? '';
  const w = s(isTV ? 208 : 168);
  return (
    <Focusable onPress={onPress} style={{ width: w }} liftOnFocus>
      {(focused) => (
        <>
          <View style={[styles.nowTile, { width: w, height: w / 1.6 }, focused && { borderColor: primary(0.45), borderWidth: 2 }]}>
            <View style={{ position: 'absolute', top: 10, left: 10, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.live }} />
            <ChannelLogo ch={ch} size={s(48)} framed={false} />
          </View>
          <Text style={[body(12.5, 600), { color: '#fff', marginTop: 8 }]} numberOfLines={1}>
            {ch.name}
          </Text>
          <Text style={[body(10.5), { color: white(0.35) }]} numberOfLines={1}>
            {cat}
          </Text>
        </>
      )}
    </Focusable>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    height: s(isTV ? 340 : 300),
    borderRadius: s(20),
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: white(0.06),
  },
  heroStripes: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: primary(0.04) },
  heroLogo: { position: 'absolute', right: s(24), top: s(24), alignItems: 'center', justifyContent: 'center' },
  heroBody: { position: 'absolute', left: s(22), bottom: s(22), right: s(22), maxWidth: '78%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: white(0.2) },
  dotActive: { width: 12, backgroundColor: white(0.7) },
  nowTile: { borderRadius: s(16), backgroundColor: colors.card, borderWidth: 1, borderColor: white(0.05), alignItems: 'center', justifyContent: 'center' },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.padX, marginTop: 20 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: layout.padX, marginTop: 14 },
  search: {
    flex: 1,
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
