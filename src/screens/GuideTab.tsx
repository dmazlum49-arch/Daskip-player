// TV-Programmführer: channels as rows, programmes on a time line from 30 min ago to +3 h.
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import React, { memo, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { ChannelLogo, Chip, Focusable, fmtTime, useEpgNow } from '../components/ui';
import type { LiveChannel } from '../lib/types';
import { useI18n } from '../i18n';
import { favKey, useApp } from '../state/AppContext';
import { openPlayer } from '../state/player';
import { body, colors, display, isTV, layout, primary, s, white } from '../theme';

const BEFORE = 30 * 60e3;
const SPAN = 3.5 * 3600e3;
const ROW_H = isTV ? s(84) : 64;
const NAME_W = isTV ? s(260) : 120;

function useNowTick() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60e3);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function GuideTab() {
  const { catalog, favorites, liveStream } = useApp();
  const cat = catalog!;
  const router = useRouter();
  const { t } = useI18n();
  const now = useNowTick();
  const start = Math.floor((now - BEFORE) / (30 * 60e3)) * 30 * 60e3;
  const end = start + SPAN;
  const [filter, setFilter] = useState<string>('fav');

  const chips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cat.live) counts.set(c.categoryId, (counts.get(c.categoryId) ?? 0) + 1);
    return [
      { key: 'fav', label: t('nav.favorites') },
      { key: 'all', label: t('common.all') },
      ...cat.categories.live.filter((c) => counts.has(c.id)).map((c) => ({ key: `c:${c.id}`, label: c.name })),
    ];
  }, [cat, t]);

  const channels = useMemo(() => {
    if (filter === 'all') return cat.live;
    if (filter === 'fav') {
      const favs = cat.live.filter((c) => favorites.has(favKey(c)));
      return favs.length ? favs : cat.live.slice(0, 60);
    }
    const id = filter.slice(2);
    return cat.live.filter((c) => c.categoryId === id);
  }, [cat, filter, favorites]);

  const play = (c: LiveChannel) =>
    openPlayer(router, {
      request: liveStream(c),
      channels,
      channelIndex: Math.max(0, channels.indexOf(c)),
      history: { kind: 'live', itemId: c.id, title: c.name, image: c.logo },
    });

  const marks = useMemo(() => {
    const out: number[] = [];
    for (let x = start; x < end; x += 30 * 60e3) out.push(x);
    return out;
  }, [start, end]);
  const nowPct = ((now - start) / (end - start)) * 100;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        horizontal
        data={chips}
        keyExtractor={(c) => c.key}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingVertical: 10, paddingHorizontal: layout.padX }}
        renderItem={({ item }) => <Chip label={item.label} selected={filter === item.key} onPress={() => setFilter(item.key)} />}
        initialNumToRender={10}
      />
      <View style={[styles.timeHead, { paddingLeft: layout.padX + NAME_W + 10, paddingRight: layout.padX }]}>
        <View style={{ flex: 1, height: s(26) }}>
          {marks.map((m) => (
            <Text key={m} style={[body(isTV ? 13 : 11, 700), styles.mark, { left: `${((m - start) / (end - start)) * 100}%` }]}>
              {fmtTime(m)}
            </Text>
          ))}
          <View style={[styles.nowLine, { left: `${nowPct}%` }]} />
        </View>
      </View>
      <FlashList
        data={channels}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <GuideRow ch={item} start={start} end={end} now={now} onPlay={() => play(item)} />}
        contentContainerStyle={{ paddingBottom: s(40) }}
      />
    </View>
  );
}

const GuideRow = memo(function GuideRow({ ch, start, end, now, onPlay }: { ch: LiveChannel; start: number; end: number; now: number; onPlay: () => void }) {
  const { t } = useI18n();
  const epg = useEpgNow(ch);
  const blocks = useMemo(() => (epg.list ?? []).filter((e) => e.end > start && e.start < end), [epg.list, start, end]);
  const pct = (x: number) => ((Math.min(end, Math.max(start, x)) - start) / (end - start)) * 100;
  return (
    <View style={[styles.row, { height: ROW_H }]}>
      <Focusable onPress={onPlay} style={[styles.name, { width: NAME_W }]} focusedStyle={styles.focused}>
        <ChannelLogo ch={ch} size={s(isTV ? 44 : 32)} framed={false} />
        <Text style={[body(isTV ? 14 : 11.5, 700), { color: '#fff', flex: 1 }]} numberOfLines={2}>
          {ch.name}
        </Text>
      </Focusable>
      <View style={styles.track}>
        {blocks.length ? (
          blocks.map((e) => {
            const live = e.start <= now && e.end > now;
            return (
              <Focusable
                key={`${e.start}`}
                onPress={onPlay}
                style={[styles.block, live && styles.blockLive, { left: `${pct(e.start)}%`, width: `${Math.max(0.5, pct(e.end) - pct(e.start))}%` }]}
                focusedStyle={styles.focused}
              >
                <Text style={[body(isTV ? 13.5 : 11, 700), { color: '#fff' }]} numberOfLines={1}>
                  {e.title}
                </Text>
                <Text style={[body(isTV ? 11.5 : 9.5, 600), { color: white(0.55) }]} numberOfLines={1}>
                  {fmtTime(e.start)} – {fmtTime(e.end)}
                </Text>
              </Focusable>
            );
          })
        ) : (
          <View style={[styles.block, { left: 0, right: 0 }]}>
            <Text style={[body(isTV ? 13 : 11, 600), { color: white(0.45) }]}>{epg.loaded ? t('live.noEpg') : t('guide.loadingRow')}</Text>
          </View>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  timeHead: { flexDirection: 'row', marginBottom: 6 },
  mark: { position: 'absolute', color: white(0.6), top: 2 },
  nowLine: { position: 'absolute', top: 0, bottom: -6, width: 2, backgroundColor: colors.live },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 10, paddingHorizontal: layout.padX, marginBottom: s(isTV ? 10 : 6) },
  name: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: s(10), borderRadius: s(12), backgroundColor: white(0.06), borderWidth: isTV ? 3 : 0, borderColor: 'transparent' },
  track: { flex: 1 },
  block: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    paddingHorizontal: s(12),
    justifyContent: 'center',
    borderRadius: s(10),
    backgroundColor: white(0.06),
    borderWidth: isTV ? 3 : 1,
    borderColor: colors.bg,
  },
  blockLive: { backgroundColor: primary(0.18) },
  focused: { borderColor: '#fff', backgroundColor: white(0.16) },
});
