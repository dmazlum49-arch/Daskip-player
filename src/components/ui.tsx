import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
  type PressableProps,
} from 'react-native';
import type { EpgEntry, LiveChannel, Movie, Series } from '../lib/types';
import { currentAndNext, favKey, useApp } from '../state/AppContext';
import { colors, font, isTV, layout, radius, s } from '../theme';
import { Icon, type IconName } from './Icon';

// ---------- Focusable: works with touch and with TV remotes (D-pad) ----------

type FocusableProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  focusedStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode | ((focused: boolean) => React.ReactNode);
  scaleOnFocus?: boolean;
};

export function Focusable({ style, focusedStyle, children, scaleOnFocus = isTV, onFocus, onBlur, ...rest }: FocusableProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      {...rest}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={({ pressed }) => [
        style,
        focused && (focusedStyle ?? styles.focusRing),
        focused && scaleOnFocus && { transform: [{ scale: 1.06 }] },
        pressed && !isTV && { opacity: 0.75 },
      ]}
    >
      {typeof children === 'function' ? children(focused) : children}
    </Pressable>
  );
}

// ---------- Basic pieces ----------

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <Text style={{ fontSize: size, fontWeight: '900', letterSpacing: -1, color: colors.text }}>
      <Text style={{ color: colors.accent }}>D</Text>ASKIP
    </Text>
  );
}

type ButtonProps = {
  label: string;
  icon?: IconName;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  hasTVPreferredFocus?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, icon, onPress, variant = 'primary', hasTVPreferredFocus, disabled, loading, style }: ButtonProps) {
  const primary = variant === 'primary';
  return (
    <Focusable
      onPress={onPress}
      disabled={disabled || loading}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={[styles.button, primary ? styles.buttonPrimary : styles.buttonSecondary, disabled && { opacity: 0.5 }, style]}
      focusedStyle={primary ? styles.buttonPrimaryFocused : styles.buttonSecondaryFocused}
    >
      {(focused) => (
        <>
          {loading ? (
            <ActivityIndicator color={primary ? '#04131C' : colors.text} />
          ) : icon ? (
            <Icon name={icon} size={s(20)} color={primary ? '#04131C' : focused ? '#04131C' : colors.text} />
          ) : null}
          <Text style={[styles.buttonText, { color: primary || focused ? '#04131C' : colors.text }]}>{label}</Text>
        </>
      )}
    </Focusable>
  );
}

export function IconButton({ name, onPress, size = 22, active, style }: { name: IconName; onPress: () => void; size?: number; active?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Focusable onPress={onPress} style={[styles.iconButton, style]} focusedStyle={styles.iconButtonFocused} hitSlop={8}>
      {(focused) => <Icon name={name} size={s(size)} color={focused ? '#04131C' : active ? colors.accent : colors.text} />}
    </Focusable>
  );
}

export function Chip({ label, count, selected, onPress }: { label: string; count?: number; selected?: boolean; onPress: () => void }) {
  return (
    <Focusable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]} focusedStyle={styles.chipFocused} scaleOnFocus={false}>
      {(focused) => (
        <Text style={[styles.chipText, selected && { color: colors.accent }, focused && { color: '#04131C' }]} numberOfLines={1}>
          {label}
          {count !== undefined ? <Text style={{ opacity: 0.6 }}>{`  ${count}`}</Text> : null}
        </Text>
      )}
    </Focusable>
  );
}

export function SectionHeader({ title, action, onAction, badge }: { title: string; action?: string; onAction?: () => void; badge?: string }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {title}
        </Text>
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {action && onAction ? (
        <Focusable onPress={onAction} style={styles.sectionAction} scaleOnFocus={false} focusedStyle={styles.sectionActionFocused}>
          <Text style={styles.sectionActionText}>{action}</Text>
          <Icon name="chevronRight" size={s(16)} color={colors.textDim} />
        </Focusable>
      ) : null}
    </View>
  );
}

export function Loading({ label }: { label?: string | null }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.accent} />
      {label ? <Text style={[styles.dim, { marginTop: 14 }]}>{label}</Text> : null}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? <Button label="Erneut versuchen" icon="refresh" variant="secondary" onPress={onRetry} style={{ marginTop: 12, alignSelf: 'flex-start' }} /> : null}
    </View>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <View style={[styles.center, { paddingVertical: 60 }]}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={[styles.dim, { textAlign: 'center', marginTop: 6 }]}>{text}</Text> : null}
    </View>
  );
}

// ---------- Cards ----------

export const PosterCard = memo(function PosterCard({
  item,
  onPress,
  width = layout.posterW,
  progress,
  hasTVPreferredFocus,
  subtitle,
}: {
  item: Movie | Series;
  onPress: () => void;
  width?: number;
  progress?: number;
  hasTVPreferredFocus?: boolean;
  subtitle?: string;
}) {
  const height = Math.round(width * 1.5);
  return (
    <Focusable onPress={onPress} style={{ width }} focusedStyle={{}} hasTVPreferredFocus={hasTVPreferredFocus}>
      {(focused) => (
        <>
          <View style={[styles.poster, { width, height }, focused && styles.posterFocused]}>
            {item.poster ? (
              <Image source={{ uri: item.poster }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={item.id} />
            ) : (
              <View style={[StyleSheet.absoluteFill, styles.posterFallback]}>
                <Text style={styles.posterFallbackText} numberOfLines={4}>
                  {item.name}
                </Text>
              </View>
            )}
            {item.rating ? (
              <View style={styles.ratingPill}>
                <Icon name="star" size={s(10)} color={colors.star} />
                <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
              </View>
            ) : null}
            {progress !== undefined ? (
              <View style={styles.progressTrack}>
                <View style={[styles.progressBar, { width: `${Math.min(100, Math.max(3, progress * 100))}%` }]} />
              </View>
            ) : null}
          </View>
          <Text style={[styles.cardTitle, focused && { color: colors.accent }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {subtitle ?? (item.year ? String(item.year) : item.kind === 'series' ? 'Serie' : 'Film')}
          </Text>
        </>
      )}
    </Focusable>
  );
});

export function useEpgNow(ch: LiveChannel | undefined, enabled = true) {
  const { getEpg } = useApp();
  const [list, setList] = useState<EpgEntry[] | null>(null);
  useEffect(() => {
    if (!ch || !enabled) return;
    let alive = true;
    getEpg(ch).then((l) => alive && setList(l));
    return () => {
      alive = false;
    };
  }, [ch?.id, enabled, getEpg]);
  return { ...currentAndNext(list ?? undefined), loaded: list !== null };
}

function epgProgress(e?: EpgEntry) {
  if (!e) return undefined;
  return Math.min(1, Math.max(0, (Date.now() - e.start) / (e.end - e.start)));
}

const fmtTime = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export { fmtTime };

export function ChannelLogo({ ch, size = 56 }: { ch: LiveChannel; size?: number }) {
  return (
    <View style={[styles.logoBox, { width: size, height: size }]}>
      {ch.logo ? (
        <Image source={{ uri: ch.logo }} style={{ width: size * 0.8, height: size * 0.8 }} contentFit="contain" cachePolicy="memory-disk" recyclingKey={ch.id} />
      ) : (
        <Text style={styles.logoFallback}>{ch.name.slice(0, 2).toUpperCase()}</Text>
      )}
    </View>
  );
}

export const LiveCard = memo(function LiveCard({ ch, onPress, hasTVPreferredFocus }: { ch: LiveChannel; onPress: () => void; hasTVPreferredFocus?: boolean }) {
  const epg = useEpgNow(ch);
  const w = layout.liveCardW;
  return (
    <Focusable onPress={onPress} style={{ width: w }} focusedStyle={{}} hasTVPreferredFocus={hasTVPreferredFocus}>
      {(focused) => (
        <>
          <View style={[styles.liveCard, { width: w, height: Math.round(w * 0.62) }, focused && styles.posterFocused]}>
            <View style={styles.liveDot} />
            {ch.logo ? (
              <Image source={{ uri: ch.logo }} style={{ width: '70%', height: '70%' }} contentFit="contain" cachePolicy="memory-disk" recyclingKey={ch.id} />
            ) : (
              <Text style={[styles.logoFallback, { fontSize: s(22) }]}>{ch.name.slice(0, 3).toUpperCase()}</Text>
            )}
            {epg.now ? (
              <View style={styles.progressTrack}>
                <View style={[styles.progressBar, { width: `${(epgProgress(epg.now) ?? 0) * 100}%` }]} />
              </View>
            ) : null}
          </View>
          <Text style={[styles.cardTitle, focused && { color: colors.accent }]} numberOfLines={1}>
            {ch.name}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {epg.now?.title ?? (ch.quality ? ch.quality : 'Live')}
          </Text>
        </>
      )}
    </Focusable>
  );
});

export const ChannelRow = memo(function ChannelRow({ ch, onPress, index }: { ch: LiveChannel; onPress: () => void; index?: number }) {
  const { favorites, toggleFavorite } = useApp();
  const fav = favorites.has(favKey(ch));
  const epg = useEpgNow(ch);
  const prog = epgProgress(epg.now);
  return (
    <View style={styles.channelRow}>
      <Focusable onPress={onPress} style={styles.channelMain} focusedStyle={styles.channelFocused} scaleOnFocus={false}>
        {(focused) => (
          <>
            <ChannelLogo ch={ch} size={s(54)} />
            <View style={{ flex: 1, marginLeft: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {index !== undefined ? <Text style={styles.channelNum}>{index + 1}</Text> : null}
                <Text style={[styles.channelName, focused && { color: colors.accent }]} numberOfLines={1}>
                  {ch.name}
                </Text>
                {ch.quality && ch.quality !== 'SD' ? (
                  <View style={styles.qualityBadge}>
                    <Text style={styles.qualityText}>{ch.quality}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.channelEpg} numberOfLines={1}>
                {epg.now ? `${fmtTime(epg.now.start)}  ${epg.now.title}` : epg.loaded ? 'Keine Programminformationen' : ' '}
              </Text>
              {prog !== undefined ? (
                <View style={[styles.progressTrack, styles.channelProgress]}>
                  <View style={[styles.progressBar, { width: `${prog * 100}%` }]} />
                </View>
              ) : null}
            </View>
            <View style={styles.playCircle}>
              <Icon name="play" size={s(16)} color={colors.accent} />
            </View>
          </>
        )}
      </Focusable>
      <IconButton name={fav ? 'heartFilled' : 'heart'} active={fav} onPress={() => toggleFavorite(favKey(ch))} />
    </View>
  );
});

// ---------- Rows ----------

export function PosterRow({ title, items, onPress, badge, action, onAction, progressFor }: {
  title: string;
  items: (Movie | Series)[];
  onPress: (i: Movie | Series) => void;
  badge?: string;
  action?: string;
  onAction?: () => void;
  progressFor?: (i: Movie | Series) => number | undefined;
}) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 26 }}>
      <SectionHeader title={title} badge={badge} action={action} onAction={onAction} />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(i) => `${i.kind}:${i.id}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: s(14), paddingVertical: isTV ? s(14) : 4 }}
        renderItem={({ item }) => <PosterCard item={item} onPress={() => onPress(item)} progress={progressFor?.(item)} />}
        initialNumToRender={8}
        windowSize={5}
        removeClippedSubviews={!isTV}
      />
    </View>
  );
}

export function LiveRow({ title, channels, onPress, action, onAction }: { title: string; channels: LiveChannel[]; onPress: (c: LiveChannel) => void; action?: string; onAction?: () => void }) {
  if (!channels.length) return null;
  return (
    <View style={{ marginTop: 26 }}>
      <SectionHeader title={title} action={action} onAction={onAction} />
      <FlatList
        horizontal
        data={channels}
        keyExtractor={(i) => i.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: layout.padX, gap: s(14), paddingVertical: isTV ? s(14) : 4 }}
        renderItem={({ item }) => <LiveCard ch={item} onPress={() => onPress(item)} />}
        initialNumToRender={6}
        windowSize={5}
      />
    </View>
  );
}

// ---------- Hero ----------

export function Hero({
  image,
  title,
  meta,
  onPlay,
  onInfo,
  playLabel = 'Jetzt ansehen',
  hasTVPreferredFocus,
}: {
  image?: string;
  title: string;
  meta?: string;
  onPlay: () => void;
  onInfo?: () => void;
  playLabel?: string;
  hasTVPreferredFocus?: boolean;
}) {
  const height = isTV ? s(420) : 520;
  return (
    <View style={{ height }}>
      {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" /> : null}
      <LinearGradient colors={['rgba(5,6,8,0.55)', 'rgba(5,6,8,0.05)', 'rgba(5,6,8,0.75)', colors.bg]} locations={[0, 0.3, 0.72, 1]} style={StyleSheet.absoluteFill} />
      {isTV ? <LinearGradient colors={[colors.bg, 'rgba(5,6,8,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
      <View style={styles.heroContent}>
        <Text style={styles.heroTitle} numberOfLines={3}>
          {title}
        </Text>
        {meta ? <Text style={styles.heroMeta}>{meta}</Text> : null}
        <View style={styles.heroButtons}>
          <Button label={playLabel} icon="play" onPress={onPlay} hasTVPreferredFocus={hasTVPreferredFocus} />
          {onInfo ? <Button label="Mehr Infos" icon="info" variant="secondary" onPress={onInfo} /> : null}
        </View>
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  focusRing: { borderColor: colors.accent, borderWidth: 3 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dim: { color: colors.textDim, fontSize: font.body },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: s(24),
    height: s(52),
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  buttonPrimary: { backgroundColor: colors.accent },
  buttonPrimaryFocused: { borderColor: '#fff', transform: [{ scale: 1.05 }] },
  buttonSecondary: { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: colors.border },
  buttonSecondaryFocused: { backgroundColor: '#fff', borderColor: '#fff', transform: [{ scale: 1.05 }] },
  buttonText: { fontSize: font.body + 1, fontWeight: '700' },
  iconButton: { width: s(44), height: s(44), borderRadius: s(22), alignItems: 'center', justifyContent: 'center' },
  iconButtonFocused: { backgroundColor: colors.accent },
  chip: {
    paddingHorizontal: s(16),
    height: s(40),
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  chipSelected: { backgroundColor: colors.accentDark },
  chipFocused: { backgroundColor: colors.accent, borderColor: '#fff' },
  chipText: { color: colors.text, fontSize: font.small + 1, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.padX, marginBottom: 10 },
  sectionTitle: { color: colors.text, fontSize: font.h2, fontWeight: '800' },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 4, borderRadius: 8 },
  sectionActionFocused: { backgroundColor: colors.surface2 },
  sectionActionText: { color: colors.textDim, fontSize: font.small },
  badge: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { color: colors.textDim, fontSize: font.tiny, fontWeight: '800', letterSpacing: 2 },
  poster: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 2, borderColor: 'transparent' },
  posterFocused: { borderColor: colors.accent },
  posterFallback: { alignItems: 'center', justifyContent: 'center', padding: 10, backgroundColor: colors.surface2 },
  posterFallbackText: { color: colors.textDim, fontWeight: '700', textAlign: 'center', fontSize: font.small },
  ratingPill: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  ratingText: { color: '#fff', fontSize: font.tiny, fontWeight: '700' },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.2)' },
  progressBar: { height: 4, backgroundColor: colors.accent },
  cardTitle: { color: colors.text, fontSize: font.small + 1, fontWeight: '600', marginTop: 8 },
  cardSub: { color: colors.textFaint, fontSize: font.tiny + 1, marginTop: 2 },
  liveCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.border,
  },
  liveDot: { position: 'absolute', top: 10, left: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.live },
  logoBox: { borderRadius: radius.sm, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoFallback: { color: colors.textDim, fontWeight: '800', fontSize: font.small },
  channelRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: layout.padX - 8, gap: 4 },
  channelMain: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent' },
  channelFocused: { borderColor: colors.accent, backgroundColor: colors.surface },
  channelNum: { color: colors.textFaint, fontSize: font.small, fontVariant: ['tabular-nums'] },
  channelName: { color: colors.text, fontSize: font.body + 1, fontWeight: '700', flexShrink: 1 },
  channelEpg: { color: colors.textDim, fontSize: font.small, marginTop: 3 },
  channelProgress: { position: 'relative', marginTop: 6, borderRadius: 2, height: 3, overflow: 'hidden', width: '70%' },
  qualityBadge: { backgroundColor: colors.surface2, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 },
  qualityText: { color: colors.textDim, fontSize: font.tiny - 1, fontWeight: '800' },
  playCircle: { width: s(40), height: s(40), borderRadius: s(20), borderWidth: 1.5, borderColor: colors.accentDark, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  heroContent: { position: 'absolute', left: layout.padX, right: layout.padX, bottom: s(24) },
  heroTitle: { color: colors.text, fontSize: font.hero, fontWeight: '900', letterSpacing: -0.5, maxWidth: isTV ? '60%' : '100%' },
  heroMeta: { color: colors.textDim, fontSize: font.body, letterSpacing: 4, marginTop: 10, fontWeight: '600' },
  heroButtons: { flexDirection: 'row', gap: 12, marginTop: 22, flexWrap: 'wrap' },
  errorBox: { marginHorizontal: layout.padX, marginTop: 16, padding: 16, borderRadius: radius.md, backgroundColor: 'rgba(255,122,122,0.08)', borderWidth: 1, borderColor: 'rgba(255,122,122,0.3)' },
  errorText: { color: colors.error, fontSize: font.body },
  emptyTitle: { color: colors.text, fontSize: font.h2, fontWeight: '700' },
});
