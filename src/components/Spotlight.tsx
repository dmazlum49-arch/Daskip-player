// iPTVX-style row: the selected title is a wide landscape card, the others are posters.
// Under the row: genre/year/rating line and the plot of the selected title.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect, useRef, useState } from 'react';
import { LayoutAnimation, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { HistoryEntry, Movie, Series } from '../lib/types';
import { useI18n } from '../i18n';
import { useApp } from '../state/AppContext';
import { black, body, colors, display, isTV, layout, primary, s, white } from '../theme';
import { Icon, type IconName } from './Icon';
import { cleanGenre, Focusable, PosterPlaceholder, ProgressBar, SectionHeader } from './ui';

type Item = Movie | Series;

const GAP = isTV ? s(18) : 12;
const POSTER_W = isTV ? s(200) : 124;
const ROW_H = Math.round(POSTER_W * 1.5);
const WIDE_W = Math.round((ROW_H * 16) / 9);

export type SpotlightTag = { label: string; icon?: IconName };

export function metaLine(item: Item, t: (k: string, v?: any) => string, extra?: { seasons?: number }) {
  const genre = item.categoryId ? cleanGenre(item.categoryId) : '';
  const parts = [item.kind === 'movie' ? t('common.movie') : t('common.series'), genre, item.year ? String(item.year) : ''];
  if (extra?.seasons) parts.push(t(extra.seasons === 1 ? 'series.seasonCount1' : 'series.seasonCount', { n: extra.seasons }));
  return parts.filter(Boolean).join(' · ').toUpperCase();
}

export const ratingText = (r?: number) => (r && r > 0 && r <= 10 ? r.toFixed(1).replace('.', ',') : null);

/** Plot of a title: series carry it in the catalog, movies are fetched (cached) when selected. */
function usePlot(item: Item | undefined, delay: number) {
  const { getMovieInfo } = useApp();
  const [plot, setPlot] = useState<{ id: string; text?: string } | null>(null);
  useEffect(() => {
    if (!item) return;
    if (item.kind === 'series') {
      setPlot({ id: item.id, text: item.plot });
      return;
    }
    let alive = true;
    const tm = setTimeout(() => {
      getMovieInfo(item)
        .then((info) => alive && setPlot({ id: item.id, text: info.plot }))
        .catch(() => alive && setPlot({ id: item.id }));
    }, delay);
    return () => {
      alive = false;
      clearTimeout(tm);
    };
  }, [item, delay, getMovieInfo]);
  return plot && item && plot.id === item.id ? plot.text : undefined;
}

export function SpotlightRow({
  title,
  items,
  onPress,
  tag,
  action,
  onAction,
  progressFor,
  autoFocus,
}: {
  autoFocus?: boolean;
  title: string;
  items: Item[];
  onPress: (i: Item) => void;
  tag?: SpotlightTag;
  action?: string;
  onAction?: () => void;
  progressFor?: (i: Item) => number | undefined;
}) {
  const { t } = useI18n();
  const [sel, setSel] = useState(0);
  const scroller = useRef<any>(null);
  const list = items.slice(0, 24);
  const current = list[Math.min(sel, list.length - 1)];
  const plot = usePlot(current, isTV ? 450 : 0);
  if (!list.length) return null;

  const select = (i: number) => {
    if (i === sel) return;
    if (isTV && Platform.OS === 'ios') LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'scaleXY'));
    setSel(i);
    scroller.current?.scrollTo({ x: i * (POSTER_W + GAP), animated: true });
  };
  const rating = ratingText(current?.rating);

  return (
    <View style={{ paddingTop: s(isTV ? 18 : 14) }}>
      <SectionHeader title={title} action={action} onAction={onAction} />
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: GAP, paddingVertical: s(8) }}
        scrollEnabled={!isTV}
      >
        {list.map((item, i) =>
          i === sel ? (
            <WideCard key={`${item.kind}:${item.id}`} item={item} tag={tag} hasTVPreferredFocus={autoFocus && i === 0} progress={progressFor?.(item)} onPress={() => onPress(item)} onFocus={() => select(i)} />
          ) : (
            <SmallCard key={`${item.kind}:${item.id}`} item={item} progress={progressFor?.(item)} onPress={() => onPress(item)} onFocus={() => select(i)} />
          )
        )}
      </ScrollView>
      {current ? (
        <View style={styles.info}>
          <Text style={[body(isTV ? 12 : 10.5, 800), styles.meta]} numberOfLines={1}>
            {metaLine(current, t)}
            {rating ? <Text style={{ color: white(0.85) }}>{`  ★ ${rating}`}</Text> : null}
          </Text>
          <Text style={[body(isTV ? 15 : 13, 500), styles.plot]} numberOfLines={isTV ? 3 : 2}>
            {plot ?? ' '}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const WideCard = memo(function WideCard({ item, tag, progress, onPress, onFocus, hasTVPreferredFocus }: { item: Item; tag?: SpotlightTag; progress?: number; onPress: () => void; onFocus: () => void; hasTVPreferredFocus?: boolean }) {
  const img = item.backdrop || item.poster;
  return (
    <Focusable onPress={onPress} onFocus={onFocus} hasTVPreferredFocus={hasTVPreferredFocus} style={[styles.wide, { width: WIDE_W, height: ROW_H }]} focusedStyle={styles.cardFocused} accessibilityLabel={item.name}>
      {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : <PosterPlaceholder title={item.name} kind={item.kind} />}
      <LinearGradient colors={['transparent', black(0.15), black(0.85)]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {tag ? (
        <View style={styles.tag}>
          {tag.icon ? <Icon name={tag.icon} size={s(isTV ? 13 : 11)} color={colors.live} strokeWidth={2.4} /> : null}
          <Text style={[body(isTV ? 11.5 : 9.5, 800), { color: '#fff', letterSpacing: 0.8 }]}>{tag.label.toUpperCase()}</Text>
        </View>
      ) : null}
      <Text style={[display(isTV ? 30 : 20, 800), styles.wideTitle]} numberOfLines={2}>
        {item.name}
      </Text>
      {progress !== undefined ? <ProgressBar value={progress} height={4} style={{ position: 'absolute', left: 14, right: 14, bottom: 10 }} /> : null}
    </Focusable>
  );
});

const SmallCard = memo(function SmallCard({ item, progress, onPress, onFocus }: { item: Item; progress?: number; onPress: () => void; onFocus: () => void }) {
  return (
    <Focusable onPress={onPress} onFocus={onFocus} style={[styles.small, { width: POSTER_W, height: ROW_H }]} focusedStyle={styles.cardFocused} accessibilityLabel={item.name}>
      {item.poster ? (
        <Image source={{ uri: item.poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={item.id} transition={150} />
      ) : (
        <PosterPlaceholder title={item.name} kind={item.kind} />
      )}
      {progress !== undefined ? <ProgressBar value={progress} style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }} /> : null}
    </Focusable>
  );
});

/** "Weiterschauen" entries as a spotlight row. */
export function ContinueSpotlight({ entries, onPress, autoFocus }: { entries: { item: Item; entry: HistoryEntry }[]; onPress: (x: { item: Item; entry: HistoryEntry }) => void; autoFocus?: boolean }) {
  const { t } = useI18n();
  if (!entries.length) return null;
  const byItem = new Map(entries.map((x) => [`${x.item.kind}:${x.item.id}`, x]));
  return (
    <SpotlightRow
      title={t('home.continue')}
      autoFocus={autoFocus}
      items={entries.map((x) => x.item)}
      tag={{ label: t('home.continue'), icon: 'play' }}
      progressFor={(i) => {
        const e = byItem.get(`${i.kind}:${i.id}`)?.entry;
        return e && e.duration ? Math.min(1, e.position / e.duration) : undefined;
      }}
      onPress={(i) => {
        const x = byItem.get(`${i.kind}:${i.id}`);
        if (x) onPress(x);
      }}
    />
  );
}

const styles = StyleSheet.create({
  wide: { borderRadius: s(isTV ? 18 : 14), overflow: 'hidden', backgroundColor: colors.card, borderWidth: isTV ? 3 : 0, borderColor: 'transparent', justifyContent: 'flex-end' },
  small: { borderRadius: s(isTV ? 16 : 12), overflow: 'hidden', backgroundColor: colors.card, borderWidth: isTV ? 3 : 0, borderColor: 'transparent' },
  cardFocused: { borderColor: '#fff', shadowColor: primary(1), shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
  wideTitle: { color: '#fff', paddingHorizontal: s(isTV ? 26 : 16), paddingBottom: s(isTV ? 22 : 14), letterSpacing: -0.5, textShadowColor: black(0.6), textShadowRadius: 10 },
  tag: {
    position: 'absolute',
    top: s(isTV ? 16 : 10),
    right: s(isTV ? 16 : 10),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: s(isTV ? 12 : 9),
    paddingVertical: s(isTV ? 6 : 4),
    borderRadius: 999,
    backgroundColor: black(0.6),
    borderWidth: 1,
    borderColor: white(0.15),
  },
  info: { paddingHorizontal: layout.padX, marginTop: s(isTV ? 10 : 6), maxWidth: WIDE_W + layout.padX * 2 + s(isTV ? 120 : 60) },
  meta: { color: white(0.7), letterSpacing: 1.4 },
  plot: { color: white(0.9), marginTop: s(isTV ? 8 : 5), lineHeight: s(isTV ? 22 : 18), minHeight: s(isTV ? 44 : 36) },
});
