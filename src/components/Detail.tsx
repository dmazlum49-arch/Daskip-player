import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { body, colors, display, isTV, layout, s, white } from '../theme';
import { Icon } from './Icon';
import { useI18n } from '../i18n';
import { Focusable, IconButton } from './ui';

export function DetailLayout({
  backdrop,
  poster,
  badge,
  title,
  meta,
  plot,
  originalTitle,
  heroOverlay,
  heroAction,
  plotMoreLabel,
  children,
}: {
  backdrop?: string;
  poster?: string;
  badge: string;
  title: string;
  meta: (string | undefined | null | false)[];
  plot?: string;
  originalTitle?: string;
  heroOverlay?: React.ReactNode;
  heroAction?: React.ReactNode;
  plotMoreLabel?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height: winH, width: winW } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const heroH = isTV ? Math.min(Math.max((winW * 9) / 16, s(450)), winH * 0.7) : Math.max((winW * 9) / 16 + insets.top, 280);
  const img = backdrop || poster;
  const y = useRef(new Animated.Value(20)).current;
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 450, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 450, useNativeDriver: true }),
    ]).start();
  }, [y, o]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: heroH }}>
          {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" blurRadius={backdrop ? 0 : 20} /> : null}
          {heroOverlay}
          <LinearGradient colors={['rgba(7,7,8,0.55)', 'rgba(7,7,8,0)', colors.bg]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
          {isTV ? <LinearGradient colors={[colors.bg, 'rgba(7,7,8,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
          {!isTV ? (
            <View style={{ position: 'absolute', top: insets.top + 8, left: 12 }}>
              <IconButton name="back" onPress={() => router.back()} style={styles.back} accessibilityLabel="Zurück" />
            </View>
          ) : null}
          {heroAction ? <View style={{ position: 'absolute', right: layout.padX, bottom: s(isTV ? 120 : 28) }}>{heroAction}</View> : null}
        </View>
        <Animated.View style={[styles.body, { opacity: o, transform: [{ translateY: y }] }]}>
          <View style={isTV ? { flexDirection: 'row', gap: s(32) } : undefined}>
            {isTV && poster ? <Image source={{ uri: poster }} style={styles.tvPoster} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <View style={{ flex: 1 }}>
              <View style={styles.badge}>
                <View style={styles.badgeDot} />
                <Text style={[body(10, 800), { color: white(0.6), letterSpacing: 2.4 }]}>{badge}</Text>
              </View>
              <Text style={[display(isTV ? 48 : 30, 700), styles.title]} numberOfLines={3}>
                {title.toUpperCase()}
              </Text>
              {originalTitle && originalTitle.toLowerCase() !== title.toLowerCase() ? (
                <Text style={[body(14), { color: white(0.45), fontStyle: 'italic', marginTop: 6 }]}>{originalTitle}</Text>
              ) : null}
              <View style={styles.metaRow}>
                {meta.filter(Boolean).map((m, i) => {
                  const t = String(m);
                  const star = t.startsWith('★');
                  return (
                    <View key={i} style={styles.metaPill}>
                      {star ? <Icon name="star" size={s(12)} color={colors.star} /> : null}
                      <Text style={[body(11.5, 600), { color: white(0.8) }]}>{t.replace('★', '').trim()}</Text>
                    </View>
                  );
                })}
              </View>
              {plot ? (
                <>
                  <Text style={[body(15), styles.plot]} numberOfLines={expanded ? undefined : 3}>
                    {plot}
                  </Text>
                  {plot.length > 140 ? (
                    <Focusable onPress={() => setExpanded((v) => !v)} style={styles.more} focusedStyle={{ borderColor: colors.primary }}>
                      <Text style={[body(14, 700), { color: '#fff' }]}>{expanded ? t('common.less') : t('common.more')}</Text>
                      <Icon name={expanded ? 'up' : 'chevronDown'} size={s(15)} color="#fff" />
                    </Focusable>
                  ) : null}
                </>
              ) : null}
              {children}
            </View>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: white(0.15) },
  body: { paddingHorizontal: layout.padX, marginTop: isTV ? -s(180) : -s(24) },
  tvPoster: { width: s(200), height: s(300), borderRadius: s(18), borderWidth: 1, borderColor: white(0.08) },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderColor: white(0.1),
    backgroundColor: 'rgba(17,17,19,0.7)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  title: { color: '#fff', marginTop: 14, letterSpacing: -0.6 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: white(0.1),
    backgroundColor: white(0.07),
    borderRadius: 999,
    paddingHorizontal: 12,
    height: s(30),
  },
  plot: { color: white(0.7), lineHeight: s(15) * 1.5, marginTop: 16, maxWidth: s(720) },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, paddingVertical: 4, paddingHorizontal: 4, borderRadius: 6, borderWidth: 2, borderColor: 'transparent' },
});
