import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
  type PressableProps,
} from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Text as SvgText } from 'react-native-svg';
import type { EpgEntry, HistoryEntry, LiveChannel, Movie, Series } from '../lib/types';
import { useI18n } from '../i18n';
import { currentAndNext, favKey, useApp } from '../state/AppContext';
import { black, body, colors, display, isTV, layout, primary, s, white } from '../theme';
import { Icon, type IconName } from './Icon';

export const LOGO_URL = 'https://media.base44.com/images/public/6aecfb451c33b77222b36111/7beb8045f_IMG_6980.jpg';
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

// ---------- Focusable: touch + TV remote ----------

type FocusableProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  focusedStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode | ((focused: boolean) => React.ReactNode);
  scaleOnFocus?: boolean | number;
  liftOnFocus?: boolean;
};

export function Focusable({ style, focusedStyle, children, scaleOnFocus = false, liftOnFocus, onFocus, onBlur, ...rest }: FocusableProps) {
  const [focused, setFocused] = useState(false);
  const scale = typeof scaleOnFocus === 'number' ? scaleOnFocus : scaleOnFocus ? 1.04 : 1;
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
        focused && focusedStyle,
        focused && (scale !== 1 || liftOnFocus) && { transform: [{ scale }, { translateY: liftOnFocus ? -s(6) : 0 }] },
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      {typeof children === 'function' ? children(focused) : children}
    </Pressable>
  );
}

// ---------- Basics ----------

export function Logo({ size = 28 }: { size?: number }) {
  // The DASKIP logo image (black background blends into the app background).
  const h = s(size);
  const w = h * (96 / 28);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="DASKIP">
      <Image source={{ uri: LOGO_URL }} style={{ width: w * 1.4, height: h * 1.4 }} contentFit="contain" cachePolicy="disk" />
    </View>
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
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, icon, onPress, variant = 'primary', hasTVPreferredFocus, disabled, loading, compact, style }: ButtonProps) {
  const isPrimary = variant === 'primary';
  return (
    <Focusable
      onPress={onPress}
      disabled={disabled || loading}
      hasTVPreferredFocus={hasTVPreferredFocus}
      scaleOnFocus
      style={[styles.button, compact && styles.buttonCompact, isPrimary ? styles.buttonPrimary : styles.buttonSecondary, disabled && { opacity: 0.5 }, style]}
      focusedStyle={isPrimary ? styles.buttonPrimaryFocused : styles.buttonSecondaryFocused}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.onPrimary : '#fff'} />
      ) : icon ? (
        <Icon name={icon} size={s(compact ? 14 : 16)} color={isPrimary ? colors.onPrimary : '#fff'} strokeWidth={2.4} />
      ) : null}
      <Text style={[isPrimary ? body(compact ? 13 : 14, 700) : body(compact ? 13 : 14, 600), { color: isPrimary ? colors.onPrimary : '#fff' }]} numberOfLines={1}>
        {label}
      </Text>
    </Focusable>
  );
}

export function IconButton({
  name,
  onPress,
  size = 18,
  active,
  variant = 'plain',
  style,
  accessibilityLabel,
}: {
  name: IconName;
  onPress: () => void;
  size?: number;
  active?: boolean;
  variant?: 'plain' | 'filled' | 'primary';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <Focusable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      style={[styles.iconButton, variant === 'filled' && { backgroundColor: white(0.08) }, variant === 'primary' && { borderWidth: 1, borderColor: primary(0.25) }, style]}
      focusedStyle={variant === 'primary' ? { borderColor: primary(0.55), backgroundColor: primary(0.1) } : { backgroundColor: white(0.16) }}
      hitSlop={6}
    >
      <Icon name={name} size={s(size)} color={active || variant === 'primary' ? colors.primary : white(0.75)} />
    </Focusable>
  );
}

export function Chip({ label, count, selected, onPress, icon }: { label: string; count?: number; selected?: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Focusable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]} focusedStyle={selected ? styles.chipSelectedFocused : styles.chipFocused}>
      {icon ? <Icon name={icon} size={s(13)} color={selected ? colors.primary : white(0.6)} /> : null}
      <Text style={[body(12.5, 600), { color: selected ? colors.primary : white(0.6) }]} numberOfLines={1}>
        {label}
        {count !== undefined ? <Text style={{ color: selected ? primary(0.6) : white(0.3) }}>{`  ·  ${count.toLocaleString('de-DE')}`}</Text> : null}
      </Text>
    </Focusable>
  );
}

export function SectionHeader({ title, action, onAction, badge, count }: { title: string; action?: string; onAction?: () => void; badge?: string; count?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
        <Text style={[display(isTV ? 18 : 15, 600), { color: '#fff', letterSpacing: -0.3 }]} numberOfLines={1}>
          {title}
          {count !== undefined ? <Text style={{ color: white(0.3) }}>{`  (${count.toLocaleString('de-DE')})`}</Text> : null}
        </Text>
        {badge ? (
          <View style={styles.badge}>
            <Text style={[body(9, 800), { color: white(0.5), letterSpacing: 1.6 }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {action && onAction ? (
        <Focusable onPress={onAction} style={styles.sectionAction} focusedStyle={{ backgroundColor: white(0.08) }}>
          <Text style={[body(12, 600), { color: white(0.45) }]}>{action}</Text>
          <Icon name="chevronRight" size={s(14)} color={white(0.45)} />
        </Focusable>
      ) : null}
    </View>
  );
}

export function Loading({ label }: { label?: string | null }) {
  return (
    <View style={styles.center}>
      <Logo size={36} />
      <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 24 }} />
      {label ? <Text style={[body(13.5), { color: colors.muted, marginTop: 14, textAlign: 'center' }]}>{label}</Text> : null}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.errorBox}>
      <Icon name="info" size={s(18)} color={colors.warning} />
      <View style={{ flex: 1 }}>
        <Text style={[body(13.5), { color: white(0.85) }]}>{message}</Text>
        {onRetry ? <Button label="Erneut versuchen" icon="refresh" variant="secondary" compact onPress={onRetry} style={{ marginTop: 12, alignSelf: 'flex-start' }} /> : null}
      </View>
    </View>
  );
}

export function Empty({ title, text, icon = 'film', action, onAction }: { title: string; text?: string; icon?: IconName; action?: string; onAction?: () => void }) {
  return (
    <View style={[styles.center, { paddingVertical: 50 }]}>
      <View style={styles.emptyTile}>
        <Icon name={icon} size={s(28)} color={colors.primary} />
      </View>
      <Text style={[display(17, 600), { color: '#fff', marginTop: 20, textAlign: 'center' }]}>{title}</Text>
      {text ? <Text style={[body(13.5), { color: colors.muted, textAlign: 'center', marginTop: 6, maxWidth: s(380) }]}>{text}</Text> : null}
      {action && onAction ? <Button label={action} variant="secondary" compact onPress={onAction} style={{ marginTop: 18 }} /> : null}
    </View>
  );
}

export function ProgressBar({ value, height = 3, track = white(0.25), style }: { value: number; height?: number; track?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }, style]}>
      <View style={{ height, width: `${Math.min(100, Math.max(0, value * 100))}%`, backgroundColor: colors.primary, borderRadius: height }} />
    </View>
  );
}

function LiveDot({ size = 4, color = colors.primary }: { size?: number; color?: string }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.45, duration: 1000, useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={{ width: size, height: size, borderRadius: size, backgroundColor: color, opacity: v }} />;
}

// ---------- Posters ----------

export function PosterPlaceholder({ title, kind }: { title: string; kind: 'movie' | 'series' | 'live' }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
      <LinearGradient colors={['#18181B', colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.placeholderTile}>
        <Icon name={kind === 'live' ? 'tv' : 'film'} size={s(20)} color={primary(0.85)} />
      </View>
      <Text style={[body(9.5, 800), { color: white(0.35), letterSpacing: 1.4, textAlign: 'center', marginTop: 10, paddingHorizontal: 10 }]} numberOfLines={2}>
        {title.toUpperCase()}
      </Text>
    </View>
  );
}

function Poster({ uri, title, kind, recyclingKey, focused }: { uri?: string; title: string; kind: 'movie' | 'series'; recyclingKey: string; focused?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!uri || failed) return <PosterPlaceholder title={title} kind={kind} />;
  return (
    <Image
      source={{ uri }}
      style={[StyleSheet.absoluteFill, focused && { transform: [{ scale: 1.06 }] }]}
      contentFit="cover"
      transition={150}
      cachePolicy="memory-disk"
      recyclingKey={recyclingKey}
      onError={() => setFailed(true)}
    />
  );
}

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
  const meta = subtitle ?? [item.year, item.categoryId && cleanGenre(item.categoryId)].filter(Boolean).join(' · ');
  return (
    <Focusable onPress={onPress} style={{ width }} hasTVPreferredFocus={hasTVPreferredFocus} liftOnFocus accessibilityLabel={`${item.name}${item.year ? `, ${item.year}` : ''}`}>
      {(focused) => (
        <>
          <View style={[styles.poster, { width, height }, focused && styles.posterFocused]}>
            <Poster uri={item.poster} title={item.name} kind={item.kind} recyclingKey={item.id} focused={focused} />
            <LinearGradient colors={['transparent', black(0.25), black(0.85)]} style={styles.posterShade} />
            {focused ? (
              <View style={styles.posterPlayWrap}>
                <View style={styles.playCircle}>
                  <Icon name="play" size={s(16)} color={colors.onPrimary} />
                </View>
              </View>
            ) : null}
            {progress !== undefined ? <ProgressBar value={progress} style={{ position: 'absolute', left: 10, right: 10, bottom: 10 }} /> : null}
          </View>
          <Text style={[body(13.5, 600), { color: focused ? '#fff' : white(0.92), marginTop: 10, letterSpacing: -0.2 }]} numberOfLines={1}>
            {item.name}
          </Text>
          {meta ? (
            <Text style={[body(11), { color: colors.muted, marginTop: 1 }]} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </>
      )}
    </Focusable>
  );
});

const GENRE_JUNK = /[|✪★]|\b(4k|uhd|fhd|hd|multi|vod|original|web)\b/gi;
export function cleanGenre(raw: string) {
  const g = String(raw || '').replace(/^\s*[|\[(]?[A-Z]{2,4}[|\])]?\s*[-:|]?\s*/, '').replace(GENRE_JUNK, ' ').replace(/\s+/g, ' ').trim();
  if (!g || g.length > 22) return '';
  return g.charAt(0).toUpperCase() + g.slice(1).toLowerCase();
}

function RankNumber({ rank }: { rank: number }) {
  const wide = rank >= 10;
  const size = s(wide ? 52 : 62);
  const w = s(wide ? 40 : 30);
  return (
    <Svg width={w} height={size * 0.95} style={{ marginRight: -s(8) }}>
      <Defs>
        <SvgGradient id={`r${rank}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#61C9FA" stopOpacity={1} />
          <Stop offset="0.55" stopColor="#61C9FA" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#61C9FA" stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <SvgText x={w} y={size * 0.8} textAnchor="end" fontFamily="Sora_800ExtraBold" fontSize={size} letterSpacing={-size * 0.06} fill={`url(#r${rank})`}>
        {String(rank)}
      </SvgText>
    </Svg>
  );
}

export const TrendCard = memo(function TrendCard({ item, rank, onPress }: { item: Movie | Series; rank: number; onPress: () => void }) {
  const pw = s(isTV ? 108 : 94);
  return (
    <Focusable onPress={onPress} style={{ width: s(isTV ? 152 : 130) }} accessibilityLabel={`Platz ${rank}: ${item.name}`}>
      {(focused) => (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <RankNumber rank={rank} />
            <View style={[styles.poster, { width: pw, height: pw * 1.5, borderRadius: s(16) }, focused && styles.posterFocused, focused && { transform: [{ translateY: -4 }] }]}>
              <Poster uri={item.poster} title={item.name} kind={item.kind} recyclingKey={item.id} focused={focused} />
              <LinearGradient colors={['transparent', black(0.3), black(0.9)]} style={styles.posterShade} />
              {focused ? (
                <View style={styles.posterPlayWrap}>
                  <View style={[styles.playCircle, { width: s(36), height: s(36) }]}>
                    <Icon name="play" size={s(14)} color={colors.onPrimary} />
                  </View>
                </View>
              ) : null}
            </View>
          </View>
          <Text style={[body(12.5, 600), { color: focused ? '#fff' : white(0.9), marginTop: 10, paddingLeft: 4 }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[body(10.5), { color: white(0.45), paddingLeft: 4 }]} numberOfLines={1}>
            {[item.year, item.kind === 'series' ? 'Serie' : 'Film'].filter(Boolean).join(' · ')}
          </Text>
        </>
      )}
    </Focusable>
  );
});

export const ContinueCard = memo(function ContinueCard({ item, entry, onPress }: { item: Movie | Series; entry: HistoryEntry; onPress: () => void }) {
  const w = s(isTV ? 320 : 256);
  const img = item.backdrop || entry.image || item.poster;
  const sub = entry.kind === 'episode' ? entry.title.split(' · ').slice(1).join(' · ') : [item.year, cleanGenre(item.categoryId)].filter(Boolean).join(' · ');
  return (
    <Focusable onPress={onPress} style={{ width: w }} accessibilityLabel={`Weiter ansehen: ${item.name}`}>
      {(focused) => (
        <>
          <View style={[styles.continueImg, { width: w, height: (w * 9) / 16 }, focused && styles.posterFocused]}>
            {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : <PosterPlaceholder title={item.name} kind={item.kind} />}
            <View style={[StyleSheet.absoluteFill, { backgroundColor: black(focused ? 0.1 : 0.3) }]} />
            {focused ? (
              <View style={styles.posterPlayWrap}>
                <View style={[styles.playCircle, { width: s(48), height: s(48) }]}>
                  <Icon name="play" size={s(18)} color={colors.onPrimary} />
                </View>
              </View>
            ) : null}
            <ProgressBar value={entry.duration ? entry.position / entry.duration : 0} height={4} style={{ position: 'absolute', left: 12, right: 12, bottom: 12 }} />
          </View>
          <Text style={[body(14, 600), { color: '#fff', marginTop: 12 }]} numberOfLines={1}>
            {item.name}
          </Text>
          {sub ? (
            <Text style={[body(12), { color: colors.muted }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </>
      )}
    </Focusable>
  );
});

// ---------- Channels ----------

export function useEpgNow(ch: LiveChannel | undefined, enabled = true) {
  const { getEpg } = useApp();
  const [list, setList] = useState<EpgEntry[] | null>(null);
  useEffect(() => {
    if (!ch || !enabled) return;
    let alive = true;
    setList(null);
    getEpg(ch).then((l) => alive && setList(l));
    return () => {
      alive = false;
    };
  }, [ch?.id, enabled, getEpg]);
  return { ...currentAndNext(list ?? undefined), list, loaded: list !== null };
}

export function epgProgress(e?: EpgEntry) {
  if (!e) return undefined;
  return Math.min(1, Math.max(0, (Date.now() - e.start) / (e.end - e.start)));
}

export const fmtTime = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const SKIP_WORDS = /^(HD|FHD|UHD|4K|SD|TV|LIVE)$/i;
export function channelInitials(name: string) {
  const words = name.split(/\s+/).filter((w) => w && !SKIP_WORDS.test(w) && /[A-Za-z0-9ÄÖÜ]/.test(w));
  return (words.slice(0, 2).map((w) => w.replace(/[^A-Za-z0-9ÄÖÜäöü]/g, '').charAt(0)).join('') || name.slice(0, 2)).toUpperCase();
}

export function ChannelLogo({ ch, size = 40, framed = true }: { ch: LiveChannel; size?: number; framed?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={[framed && styles.logoBox, { width: size, height: size, borderRadius: framed ? size * 0.3 : 0 }]}>
      {ch.logo && !failed ? (
        <Image
          source={{ uri: ch.logo }}
          style={{ width: size - (framed ? 10 : 0), height: size - (framed ? 10 : 0) }}
          contentFit="contain"
          cachePolicy="memory-disk"
          recyclingKey={ch.id}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={[display(Math.max(11, size * 0.32), 700), { color: white(0.4) }]}>{channelInitials(ch.name)}</Text>
      )}
    </View>
  );
}

/** Channel card (Home, favourites, search) */
export const LiveCard = memo(function LiveCard({ ch, onPress, hasTVPreferredFocus }: { ch: LiveChannel; onPress: () => void; hasTVPreferredFocus?: boolean }) {
  const epg = useEpgNow(ch);
  const { catalog } = useApp();
  const cat = catalog?.categories.live.find((c) => c.id === ch.categoryId)?.name ?? '';
  const prog = epgProgress(epg.now);
  return (
    <Focusable onPress={onPress} hasTVPreferredFocus={hasTVPreferredFocus} style={[styles.channelCard, { width: layout.liveCardW }]} focusedStyle={styles.channelCardFocused}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <ChannelLogo ch={ch} size={s(40)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[body(13, 600), { color: '#fff' }]} numberOfLines={1}>
            {ch.name}
          </Text>
          <Text style={[body(9, 700), { color: white(0.3), letterSpacing: 1, marginTop: 2 }]} numberOfLines={1}>
            {cat.toUpperCase()}
          </Text>
        </View>
        <View style={styles.liveBadge}>
          <LiveDot />
          <Text style={[body(8, 800), { color: colors.primary, letterSpacing: 0.8 }]}>LIVE</Text>
        </View>
      </View>
      <Text style={[body(11.5), { color: white(0.45), marginTop: 10 }]} numberOfLines={1}>
        {epg.now?.title ?? (epg.loaded ? 'Keine Programminfo' : ' ')}
      </Text>
      {prog !== undefined ? <ProgressBar value={prog} height={2} track={white(0.1)} style={{ marginTop: 8 }} /> : null}
    </Focusable>
  );
});

export const ChannelRow = memo(function ChannelRow({ ch, onPress, index, active }: { ch: LiveChannel; onPress: () => void; index?: number; active?: boolean }) {
  const { favorites, toggleFavorite } = useApp();
  const fav = favorites.has(favKey(ch));
  const epg = useEpgNow(ch);
  const prog = epgProgress(epg.now);
  return (
    <View style={[styles.channelRow, active && { backgroundColor: white(0.06) }]}>
      <Focusable onPress={onPress} style={styles.channelMain} focusedStyle={styles.channelRowFocused}>
        {(focused) => (
          <>
            {index !== undefined ? (
              <Text style={[display(10, 600), styles.channelNum]} numberOfLines={1}>
                {index + 1}
              </Text>
            ) : null}
            <ChannelLogo ch={ch} size={s(40)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[body(13.5, 600), { color: active || focused ? '#fff' : white(0.88), flexShrink: 1 }]} numberOfLines={1}>
                  {ch.name}
                </Text>
                {active ? (
                  <Text style={[body(9, 700), { color: colors.live, letterSpacing: 1 }]}>LIVE</Text>
                ) : ch.quality && ch.quality !== 'SD' ? (
                  <Text style={[body(9, 700), { color: white(0.25), letterSpacing: 1 }]}>{ch.quality}</Text>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                <Text style={[body(11), { color: epg.now ? white(0.55) : white(0.3), flex: 1 }]} numberOfLines={1}>
                  {epg.now ? epg.now.title : epg.loaded ? 'Keine Programminfo' : ' '}
                </Text>
                {epg.now ? <Text style={[body(10, 500), { color: white(0.3), fontVariant: ['tabular-nums'] }]}>{fmtTime(epg.now.start)}</Text> : null}
              </View>
              {prog !== undefined ? <ProgressBar value={prog} height={2} track={white(0.1)} style={{ marginTop: 5 }} /> : null}
            </View>
            <View style={[styles.playRing, focused && { borderColor: primary(0.55) }]}>
              <Icon name="play" size={s(13)} color={focused ? colors.primary : primary(0.8)} />
            </View>
          </>
        )}
      </Focusable>
      <IconButton
        name={fav ? 'heartFilled' : 'heart'}
        active={fav}
        size={16}
        onPress={() => toggleFavorite(favKey(ch))}
        accessibilityLabel={fav ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}
      />
    </View>
  );
});

// ---------- Rows ----------

function Row<T>({ data, keyOf, render, gap = layout.rowGap }: { data: T[]; keyOf: (t: T) => string; render: (t: T, i: number) => React.ReactElement; gap?: number }) {
  return (
    <FlatList
      horizontal
      data={data}
      keyExtractor={keyOf}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: layout.padX, gap, paddingTop: 4, paddingBottom: s(isTV ? 18 : 16) }}
      renderItem={({ item, index }) => render(item, index)}
      initialNumToRender={8}
      windowSize={5}
      removeClippedSubviews={!isTV}
    />
  );
}

export function RowFrame({ title, badge, action, onAction, children, count }: { title: string; badge?: string; action?: string; onAction?: () => void; children: React.ReactNode; count?: number }) {
  return (
    <View style={{ paddingTop: s(16) }}>
      <SectionHeader title={title} badge={badge} action={action} onAction={onAction} count={count} />
      {children}
    </View>
  );
}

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
    <RowFrame title={title} badge={badge} action={action} onAction={onAction}>
      <Row data={items} keyOf={(i) => `${i.kind}:${i.id}`} render={(i) => <PosterCard item={i} onPress={() => onPress(i)} progress={progressFor?.(i)} />} />
    </RowFrame>
  );
}

export function TrendRow({ title, items, onPress }: { title?: string; items: (Movie | Series)[]; onPress: (i: Movie | Series) => void }) {
  const { t } = useI18n();
  if (!items.length) return null;
  return (
    <RowFrame title={title ?? t('library.trending')} badge="TOP 10">
      <Row data={items.slice(0, 10)} keyOf={(i) => `${i.kind}:${i.id}`} gap={s(14)} render={(i, idx) => <TrendCard item={i} rank={idx + 1} onPress={() => onPress(i)} />} />
    </RowFrame>
  );
}

export function ContinueRow({ entries, onPress }: { entries: { item: Movie | Series; entry: HistoryEntry }[]; onPress: (x: { item: Movie | Series; entry: HistoryEntry }) => void }) {
  const { t } = useI18n();
  if (!entries.length) return null;
  return (
    <RowFrame title={t('home.continue')}>
      <Row data={entries} keyOf={(x) => x.entry.key} render={(x) => <ContinueCard item={x.item} entry={x.entry} onPress={() => onPress(x)} />} />
    </RowFrame>
  );
}

export function LiveRow({ title, channels, onPress, action, onAction }: { title: string; channels: LiveChannel[]; onPress: (c: LiveChannel) => void; action?: string; onAction?: () => void }) {
  if (!channels.length) return null;
  return (
    <RowFrame title={title} action={action} onAction={onAction}>
      <Row data={channels} keyOf={(c) => c.id} render={(c) => <LiveCard ch={c} onPress={() => onPress(c)} />} />
    </RowFrame>
  );
}

// ---------- Hero ----------

export type HeroItem = { key: string; image?: string; title: string; year?: number | string };

export function Hero({
  items,
  onPlay,
  onInfo,
  playLabel,
  hasTVPreferredFocus,
}: {
  items: HeroItem[];
  onPlay: (index: number) => void;
  onInfo?: (index: number) => void;
  playLabel?: string;
  hasTVPreferredFocus?: boolean;
}) {
  const { t } = useI18n();
  const { height: winH } = useWindowDimensions();
  const height = Math.min(s(640), Math.max(s(420), winH * 0.8));
  const list = items.slice(0, 5);
  const [index, setIndex] = useState(0);
  const zoom = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const textY = useRef(new Animated.Value(0)).current;
  const textO = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % list.length), 9000);
    return () => clearInterval(t);
  }, [list.length]);

  useEffect(() => {
    zoom.setValue(1.06);
    fade.setValue(0.2);
    textY.setValue(32);
    textO.setValue(0);
    Animated.parallel([
      Animated.timing(zoom, { toValue: 1, duration: 1600, easing: EASE, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 1600, easing: EASE, useNativeDriver: true }),
      Animated.timing(textY, { toValue: 0, duration: 900, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(textO, { toValue: 1, duration: 900, delay: 150, useNativeDriver: true }),
    ]).start();
  }, [index, zoom, fade, textY, textO]);

  const item = list[Math.min(index, list.length - 1)];
  if (!item) return <View style={{ height: s(isTV ? 120 : 110) }} />;

  return (
    <View style={{ height }}>
      {item.image ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade, transform: [{ scale: zoom }] }]}>
          <Image source={{ uri: item.image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        </Animated.View>
      ) : null}
      <LinearGradient colors={[colors.bg, 'rgba(7,7,8,0.8)', 'rgba(7,7,8,0.1)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(7,7,8,0.55)', 'rgba(7,7,8,0.05)', colors.bg]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.heroContent, { opacity: textO, transform: [{ translateY: textY }] }]}>
        <Text style={[display(isTV ? 64 : 41.6, 700), styles.heroTitle]} numberOfLines={2}>
          {item.title}
        </Text>
        {item.year ? <Text style={[body(13, 600), { color: white(0.45), letterSpacing: 3.9, marginTop: 16 }]}>{String(item.year)}</Text> : null}
        <View style={styles.heroButtons}>
          <Button label={playLabel ?? t('hero.watch')} icon="play" onPress={() => onPlay(index)} hasTVPreferredFocus={hasTVPreferredFocus} />
          {onInfo ? <Button label={t('hero.info')} icon="info" variant="secondary" onPress={() => onInfo(index)} /> : null}
        </View>
      </Animated.View>
      {list.length > 1 ? (
        <View style={styles.heroDots} pointerEvents="none">
          {list.map((x, i) => (
            <View key={x.key} style={[styles.heroDot, i === index && styles.heroDotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: s(28),
    height: s(isTV ? 48 : 50),
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  buttonCompact: { height: s(40), paddingHorizontal: s(18) },
  buttonPrimary: { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 14 } },
  buttonPrimaryFocused: { borderColor: '#fff' },
  buttonSecondary: { backgroundColor: white(0.06), borderColor: white(0.15) },
  buttonSecondaryFocused: { backgroundColor: white(0.14), borderColor: white(0.35) },
  iconButton: { width: s(40), height: s(40), borderRadius: s(20), alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: s(16),
    height: s(38),
    borderRadius: 999,
    backgroundColor: white(0.06),
    borderWidth: 2,
    borderColor: 'transparent',
  },
  chipSelected: { backgroundColor: primary(0.16) },
  chipFocused: { backgroundColor: white(0.14), borderColor: primary(0.6) },
  chipSelectedFocused: { backgroundColor: primary(0.24), borderColor: primary(0.6) },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.padX, marginBottom: s(12) },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 8 },
  badge: { borderWidth: 1, borderColor: white(0.08), backgroundColor: white(0.05), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  poster: {
    borderRadius: s(18),
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: white(0.08),
  },
  posterFocused: { borderColor: primary(0.45), borderWidth: 2, shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 24, shadowOffset: { width: 0, height: 14 } },
  posterShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '40%' },
  posterPlayWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  playCircle: {
    width: s(44),
    height: s(44),
    borderRadius: 999,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.9,
    shadowRadius: 18,
  },
  placeholder: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  placeholderTile: { width: s(48), height: s(48), borderRadius: s(16), backgroundColor: white(0.06), borderWidth: 1, borderColor: white(0.1), alignItems: 'center', justifyContent: 'center' },
  continueImg: { borderRadius: s(12), overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: white(0.05) },
  logoBox: { backgroundColor: white(0.055), borderWidth: 1, borderColor: white(0.07), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  channelCard: { borderRadius: s(20), borderWidth: 1, borderColor: white(0.07), backgroundColor: white(0.035), padding: s(12) },
  channelCardFocused: { borderColor: primary(0.45), backgroundColor: white(0.06) },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: primary(0.15), borderRadius: 999, paddingHorizontal: 6, paddingVertical: 3 },
  channelRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: layout.padX - 8, borderRadius: s(14), paddingRight: 4 },
  channelMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: s(12), minHeight: s(62), paddingHorizontal: 8, paddingVertical: 8, borderRadius: s(14), borderWidth: 1.5, borderColor: 'transparent' },
  channelRowFocused: { backgroundColor: white(0.1), borderColor: primary(0.35) },
  channelNum: { width: s(22), textAlign: 'right', color: white(0.3), fontVariant: ['tabular-nums'] },
  playRing: { width: s(36), height: s(36), borderRadius: 999, borderWidth: 1.5, borderColor: primary(0.25), alignItems: 'center', justifyContent: 'center' },
  heroContent: { position: 'absolute', left: isTV ? s(80) : layout.padX, right: layout.padX, bottom: s(isTV ? 110 : 80), maxWidth: s(672) },
  heroTitle: { color: '#fff', lineHeight: s(isTV ? 64 : 41.6) * 1.0, letterSpacing: -s(isTV ? 64 : 41.6) * 0.03, textShadowColor: black(0.65), textShadowRadius: 30, textShadowOffset: { width: 0, height: 10 } },
  heroButtons: { flexDirection: 'row', gap: 12, marginTop: s(30), flexWrap: 'wrap' },
  heroDots: { position: 'absolute', right: layout.padX, bottom: s(36), flexDirection: 'row', gap: 8, alignItems: 'center' },
  heroDot: { width: s(20), height: 3, borderRadius: 3, backgroundColor: white(0.2) },
  heroDotActive: { width: s(40), backgroundColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.6, shadowRadius: 8 },
  errorBox: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: layout.padX,
    marginTop: 16,
    padding: 16,
    borderRadius: s(20),
    backgroundColor: 'rgba(251,191,36,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.25)',
  },
  emptyTile: { width: s(64), height: s(64), borderRadius: s(20), backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: white(0.06) },
});
