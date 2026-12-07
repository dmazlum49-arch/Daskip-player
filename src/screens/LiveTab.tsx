// Live TV in the iPTVX layout: channel list on the left, running preview on the right,
// "Jetzt auf Sendung" / "Demnächst" under the preview. Phones: preview on top, list below.
import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, TextInput, TVFocusGuideView, useWindowDimensions, View } from 'react-native';
import { Icon } from '../components/Icon';
import { ChannelLogo, Chip, Empty, epgProgress, Focusable, fmtTime, IconButton, ProgressBar, useEpgNow } from '../components/ui';
import { dedupeKey } from '../lib/clean';
import { USER_AGENT } from '../lib/http';
import type { EpgEntry, LiveChannel } from '../lib/types';
import { useI18n } from '../i18n';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { black, body, colors, display, isTV, layout, primary, s, white } from '../theme';

type Filter = { type: 'all' } | { type: 'fav' } | { type: 'recent' } | { type: 'cat'; id: string };

/** AVPlayer cannot open raw MPEG-TS: Xtream servers deliver the same live channel as HLS. */
export const appleLiveUri = (uri: string) => (Platform.OS === 'ios' ? uri.replace(/\.ts(\?|$)/i, '.m3u8$1') : uri);

export function LiveTab() {
  const { catalog, favorites, history, liveStream, toggleFavorite } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const { t, fmt } = useI18n();
  const { width } = useWindowDimensions();
  const wide = isTV || width >= 900;
  const [filter, setFilter] = useState<Filter>({ type: 'all' });
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query);

  const recentIds = useMemo(() => history.filter((h) => h.kind === 'live').map((h) => h.itemId), [history]);

  const channels = useMemo(() => {
    let list: LiveChannel[];
    if (filter.type === 'fav') list = cat.live.filter((c) => favorites.has(favKey(c)));
    else if (filter.type === 'recent') list = recentIds.map((id) => cat.liveById.get(id)).filter((c): c is LiveChannel => !!c);
    else if (filter.type === 'cat') list = cat.live.filter((c) => c.categoryId === filter.id);
    else list = cat.live;
    const term = dedupeKey(q);
    if (term.length >= 2) list = list.filter((c) => dedupeKey(c.name).includes(term));
    return list;
  }, [cat, filter, favorites, recentIds, q]);

  const chips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cat.live) counts.set(c.categoryId, (counts.get(c.categoryId) ?? 0) + 1);
    const favCount = cat.live.reduce((n, c) => n + (favorites.has(favKey(c)) ? 1 : 0), 0);
    return [
      { key: 'all', label: t('common.all'), count: cat.live.length, f: { type: 'all' } as Filter },
      { key: 'fav', label: t('nav.favorites'), count: favCount, f: { type: 'fav' } as Filter },
      { key: 'recent', label: t('live.recent'), count: recentIds.length, f: { type: 'recent' } as Filter },
      ...cat.categories.live.filter((c) => counts.has(c.id)).map((c) => ({ key: `c:${c.id}`, label: c.name, count: counts.get(c.id)!, f: { type: 'cat', id: c.id } as Filter })),
    ];
  }, [cat, favorites, recentIds, t]);
  const isSel = (f: Filter) => f.type === filter.type && (f.type !== 'cat' || (filter.type === 'cat' && filter.id === f.id));

  // channel in the preview (initial: last watched, else the first one)
  const [preview, setPreview] = useState<LiveChannel | undefined>(() => (recentIds[0] ? cat.liveById.get(recentIds[0]) : undefined) ?? cat.live[0]);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);

  const play = (c: LiveChannel) =>
    openPlayer(router, {
      request: liveStream(c),
      channels,
      channelIndex: Math.max(0, channels.indexOf(c)),
      history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
    });

  const onFocusChannel = (c: LiveChannel) => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => setPreview(c), 550);
  };
  // phones: first tap shows the channel in the preview, second tap opens fullscreen
  const onPressChannel = (c: LiveChannel) => {
    if (isTV || preview?.id === c.id) play(c);
    else setPreview(c);
  };

  const chipRow = (
    <FlatList
      horizontal
      data={chips}
      keyExtractor={(c) => c.key}
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingVertical: 10, paddingHorizontal: wide ? 0 : layout.padX }}
      renderItem={({ item }) => <Chip label={item.label} count={item.count} selected={isSel(item.f)} onPress={() => setFilter(item.f)} />}
      initialNumToRender={10}
    />
  );

  const list = (
    <FlashList
      data={channels}
      keyExtractor={(c) => c.id}
      extraData={preview?.id}
      renderItem={({ item }) => (
        <ChannelCard
          ch={item}
          active={item.id === preview?.id}
          fav={favorites.has(favKey(item))}
          onPress={() => onPressChannel(item)}
          onLongPress={() => toggleFavorite(favKey(item))}
          onFocus={() => onFocusChannel(item)}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: s(isTV ? 12 : 8) }} />}
      contentContainerStyle={{ paddingBottom: s(40), paddingHorizontal: wide ? 4 : layout.padX, paddingTop: 4 }}
      ListEmptyComponent={<Empty icon="tv" title={filter.type === 'fav' ? t('fav.title') : t('live.none')} />}
    />
  );

  const search = (
    <View style={[styles.search, !wide && { marginHorizontal: layout.padX }]}>
      <Icon name="search" size={s(16)} color={white(0.4)} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={`${t('live.searchPlaceholder')} · ${fmt(channels.length)}`}
        placeholderTextColor={white(0.35)}
        style={[body(14), styles.searchInput]}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {query ? <IconButton name="close" size={14} onPress={() => setQuery('')} /> : null}
    </View>
  );

  if (wide) {
    return (
      <View style={styles.wideRoot}>
        <FocusGroup style={styles.leftCol}>
          {!isTV ? search : null}
          {chipRow}
          <View style={{ flex: 1 }}>{list}</View>
        </FocusGroup>
        <View style={styles.rightCol}>
          <LivePreview ch={preview} onOpen={() => preview && play(preview)} />
          <NowNext ch={preview} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: layout.padX }}>
        <LivePreview ch={preview} onOpen={() => preview && play(preview)} />
        <NowNext ch={preview} compact />
      </View>
      <View style={{ height: 10 }} />
      {search}
      {chipRow}
      <View style={{ flex: 1 }}>{list}</View>
    </View>
  );
}

function FocusGroup({ style, children }: { style?: any; children: React.ReactNode }) {
  if (isTV && TVFocusGuideView) {
    return (
      <TVFocusGuideView autoFocus style={style}>
        {children}
      </TVFocusGuideView>
    );
  }
  return <View style={style}>{children}</View>;
}

// ---------- channel card ----------

const ChannelCard = memo(function ChannelCard({
  ch,
  active,
  fav,
  onPress,
  onLongPress,
  onFocus,
}: {
  ch: LiveChannel;
  active: boolean;
  fav: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onFocus: () => void;
}) {
  const { t } = useI18n();
  const epg = useEpgNow(ch);
  const prog = epgProgress(epg.now);
  return (
    <Focusable onPress={onPress} onLongPress={onLongPress} onFocus={onFocus} style={[styles.card, active && styles.cardActive]} focusedStyle={styles.cardFocused}>
      <View style={styles.logoBox}>
        <ChannelLogo ch={ch} size={s(isTV ? 64 : 46)} framed={false} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[display(isTV ? 17 : 14, 700), { color: '#fff', flexShrink: 1 }]} numberOfLines={1}>
            {ch.name}
          </Text>
          {fav ? <Icon name="heartFilled" size={s(12)} color={colors.live} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: s(5) }}>
          <View style={styles.qBadge}>
            <Text style={[body(isTV ? 9.5 : 8.5, 800), { color: white(0.7) }]}>{ch.quality ?? 'SD'}</Text>
          </View>
          <Text style={[body(isTV ? 13 : 11.5, 600), { color: white(0.8), flexShrink: 1 }]} numberOfLines={1}>
            {epg.now?.title ?? (epg.loaded ? t('live.noEpg') : '…')}
          </Text>
        </View>
        {epg.now ? (
          <>
            <Text style={[body(isTV ? 12 : 10.5, 600), { color: white(0.55), marginTop: s(3) }]}>
              {fmtTime(epg.now.start)} – {fmtTime(epg.now.end)}
            </Text>
            {prog !== undefined ? <ProgressBar value={prog} height={3} style={{ marginTop: s(6) }} /> : null}
          </>
        ) : null}
      </View>
    </Focusable>
  );
});

// ---------- preview ----------

function LivePreview({ ch, onOpen }: { ch?: LiveChannel; onOpen: () => void }) {
  const { liveStream } = useApp();
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const active = useRef(true);
  const player = useVideoPlayer(null, (p) => {
    p.muted = false;
    p.loop = false;
  });

  const load = useCallback(() => {
    if (!ch) return;
    const uri = appleLiveUri(liveStream(ch).uri);
    if (!uri) return setState('error');
    setState('loading');
    player
      .replaceAsync({ uri, headers: { 'User-Agent': USER_AGENT }, contentType: /\.m3u8(\?|$)/i.test(uri) ? 'hls' : 'auto' })
      .then(() => active.current && player.play())
      .catch(() => setState('error'));
  }, [ch, liveStream, player]);

  useEffect(load, [load]);

  // stop the preview while the fullscreen player (or another screen) is on top
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      if (ch) player.play();
      return () => {
        active.current = false;
        player.pause();
      };
    }, [player, ch])
  );

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') setState('ready');
    else if (status === 'error') setState('error');
  });

  return (
    <Focusable onPress={onOpen} style={styles.preview} focusedStyle={styles.cardFocused} accessibilityLabel={ch?.name}>
      <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} />
      {state !== 'ready' && ch ? (
        <View style={[StyleSheet.absoluteFill, styles.previewCover]}>
          <ChannelLogo ch={ch} size={s(isTV ? 110 : 70)} framed={false} />
          {state === 'loading' ? <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} /> : null}
        </View>
      ) : null}
      <View style={styles.badges}>
        <View style={[styles.badge, { backgroundColor: colors.live }]}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' }} />
          <Text style={[body(isTV ? 12 : 10, 800), { color: '#fff' }]}>LIVE</Text>
        </View>
        {ch?.quality && ch.quality !== 'SD' ? (
          <View style={styles.badge}>
            <Text style={[body(isTV ? 12 : 10, 800), { color: '#fff' }]}>{ch.quality}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.expand}>
        <Icon name="expand" size={s(isTV ? 18 : 14)} color="#fff" />
      </View>
    </Focusable>
  );
}

// ---------- now / next ----------

function NowNext({ ch, compact }: { ch?: LiveChannel; compact?: boolean }) {
  const { t } = useI18n();
  const epg = useEpgNow(ch, !!ch);
  const upcoming: EpgEntry[] = useMemo(() => {
    const now = Date.now();
    return (epg.list ?? []).filter((e) => e.start > now).slice(0, compact ? 1 : 4);
  }, [epg.list, compact]);
  const prog = epgProgress(epg.now);

  if (compact) {
    return (
      <View style={styles.compactInfo}>
        <Text style={[display(15, 700), { color: '#fff' }]} numberOfLines={1}>
          {ch?.name}
        </Text>
        <Text style={[body(12.5, 600), { color: white(0.8), marginTop: 2 }]} numberOfLines={1}>
          {epg.now ? `${fmtTime(epg.now.start)} – ${fmtTime(epg.now.end)}  ${epg.now.title}` : epg.loaded ? t('live.noEpg') : '…'}
        </Text>
        {prog !== undefined ? <ProgressBar value={prog} height={3} style={{ marginTop: 6 }} /> : null}
        {upcoming[0] ? (
          <Text style={[body(11.5, 500), { color: white(0.5), marginTop: 4 }]} numberOfLines={1}>
            {t('live.upcoming')}: {fmtTime(upcoming[0].start)} {upcoming[0].title}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.panels}>
      <View style={[styles.panel, { flex: 1.15 }]}>
        <PanelTitle label={t('live.onAir')} />
        {epg.now ? (
          <>
            <Text style={[display(isTV ? 24 : 18, 700), { color: '#fff', marginTop: s(10) }]} numberOfLines={2}>
              {epg.now.title}
            </Text>
            <Text style={[body(isTV ? 13 : 12, 600), { color: white(0.6), marginTop: s(6) }]}>
              {fmtTime(epg.now.start)} – {fmtTime(epg.now.end)}
            </Text>
            {prog !== undefined ? <ProgressBar value={prog} height={4} style={{ marginTop: s(10) }} /> : null}
            {epg.now.description ? (
              <Text style={[body(isTV ? 13.5 : 12, 500), { color: white(0.75), marginTop: s(12), lineHeight: s(isTV ? 20 : 17) }]} numberOfLines={5}>
                {epg.now.description}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Text style={[display(isTV ? 24 : 18, 700), { color: '#fff', marginTop: s(10) }]}>{epg.loaded || !ch ? t('live.noEpg') : '…'}</Text>
            {epg.loaded ? <Text style={[body(isTV ? 12.5 : 11.5), { color: white(0.6), marginTop: s(6) }]}>{t('live.noEpgText')}</Text> : null}
          </>
        )}
      </View>
      <View style={[styles.panel, { flex: 1 }]}>
        <PanelTitle label={t('live.upcoming')} />
        {upcoming.length ? (
          upcoming.map((e) => (
            <View key={`${e.start}`} style={styles.nextRow}>
              <Text style={[body(isTV ? 13 : 12, 700), { color: colors.primary, width: s(isTV ? 64 : 50) }]}>{fmtTime(e.start)}</Text>
              <Text style={[body(isTV ? 14 : 12.5, 600), { color: '#fff', flex: 1 }]} numberOfLines={1}>
                {e.title}
              </Text>
            </View>
          ))
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: s(12) }}>
            <Icon name="tv" size={s(isTV ? 40 : 28)} color={white(0.5)} />
            <Text style={[display(isTV ? 18 : 14, 700), { color: '#fff', marginTop: s(10) }]}>{epg.loaded || !ch ? t('live.noEpg') : '…'}</Text>
            <Text style={[body(isTV ? 12 : 11), { color: white(0.55), marginTop: 4, textAlign: 'center' }]}>{t('live.noUpcoming')}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

function PanelTitle({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 3, height: s(18), borderRadius: 2, backgroundColor: colors.live }} />
      <Text style={[body(isTV ? 13 : 11.5, 800), { color: '#fff', letterSpacing: 1.2 }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wideRoot: { flex: 1, flexDirection: 'row', paddingHorizontal: layout.padX, gap: s(isTV ? 28 : 20), paddingTop: s(6) },
  leftCol: { width: isTV ? s(470) : 380 },
  rightCol: { flex: 1, paddingTop: s(10), paddingBottom: s(24) },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(isTV ? 16 : 12),
    padding: s(isTV ? 14 : 10),
    borderRadius: s(isTV ? 16 : 14),
    backgroundColor: white(0.06),
    borderWidth: isTV ? 3 : 1.5,
    borderColor: 'transparent',
  },
  cardActive: { borderColor: primary(0.7), backgroundColor: primary(0.1) },
  cardFocused: { borderColor: '#fff', backgroundColor: white(0.14) },
  logoBox: { width: s(isTV ? 92 : 64), height: s(isTV ? 80 : 56), borderRadius: s(12), backgroundColor: primary(0.14), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  qBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, borderWidth: 1, borderColor: white(0.3) },
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: s(isTV ? 18 : 14), overflow: 'hidden', backgroundColor: '#000', borderWidth: isTV ? 3 : 0, borderColor: 'transparent' },
  previewCover: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  badges: { position: 'absolute', top: s(isTV ? 16 : 10), left: s(isTV ? 16 : 10), flexDirection: 'row', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: s(isTV ? 12 : 8), paddingVertical: s(isTV ? 6 : 4), borderRadius: s(8), backgroundColor: black(0.6) },
  expand: { position: 'absolute', right: s(isTV ? 16 : 10), bottom: s(isTV ? 16 : 10), padding: 8, borderRadius: 999, backgroundColor: black(0.55) },
  panels: { flex: 1, flexDirection: 'row', gap: s(isTV ? 20 : 14), marginTop: s(isTV ? 20 : 14) },
  panel: { borderRadius: s(isTV ? 18 : 14), backgroundColor: white(0.06), padding: s(isTV ? 22 : 16) },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: s(14) },
  compactInfo: { marginTop: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 42, borderRadius: 14, backgroundColor: white(0.06), borderWidth: 1, borderColor: white(0.1), paddingLeft: 14, marginTop: 6 },
  searchInput: { flex: 1, color: '#fff', height: '100%' },
});
