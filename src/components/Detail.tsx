import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, isTV, layout, radius, s } from '../theme';
import { Icon } from './Icon';
import { Focusable, IconButton } from './ui';

export function DetailLayout({
  backdrop,
  poster,
  badge,
  title,
  meta,
  plot,
  children,
}: {
  backdrop?: string;
  poster?: string;
  badge: string;
  title: string;
  meta: (string | undefined | null | false)[];
  plot?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(false);
  const heroH = isTV ? s(360) : 330;
  const img = backdrop || poster;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={{ height: heroH }}>
          {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" blurRadius={backdrop ? 0 : 18} /> : null}
          <LinearGradient colors={['rgba(5,6,8,0.5)', 'rgba(5,6,8,0)', colors.bg]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
          {!isTV ? (
            <View style={{ position: 'absolute', top: insets.top + 8, left: 12 }}>
              <IconButton name="back" onPress={() => router.back()} style={styles.back} />
            </View>
          ) : null}
        </View>
        <View style={[styles.body, isTV && { flexDirection: 'row', gap: s(32) }]}>
          {isTV && poster ? (
            <Image source={{ uri: poster }} style={styles.tvPoster} contentFit="cover" cachePolicy="memory-disk" />
          ) : null}
          <View style={{ flex: 1 }}>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            <View style={styles.metaRow}>
              {meta.filter(Boolean).map((m, i) => (
                <View key={i} style={styles.metaPill}>
                  {String(m).startsWith('★') ? <Icon name="star" size={s(13)} color={colors.star} /> : null}
                  <Text style={styles.metaText}>{String(m).replace('★', '').trim()}</Text>
                </View>
              ))}
            </View>
            {plot ? (
              <>
                <Text style={styles.plot} numberOfLines={expanded ? undefined : 3}>
                  {plot}
                </Text>
                {plot.length > 140 ? (
                  <Focusable onPress={() => setExpanded((v) => !v)} style={styles.more} scaleOnFocus={false}>
                    <Text style={styles.moreText}>{expanded ? 'Weniger anzeigen' : 'Mehr anzeigen'}</Text>
                    <Icon name={expanded ? 'up' : 'chevronDown'} size={s(16)} color={colors.text} />
                  </Focusable>
                ) : null}
              </>
            ) : null}
            {children}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  body: { paddingHorizontal: layout.padX, marginTop: isTV ? -s(160) : -40 },
  tvPoster: { width: s(220), height: s(330), borderRadius: radius.lg },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(16,19,24,0.8)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  badgeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  badgeText: { color: colors.textDim, fontSize: font.small, fontWeight: '800', letterSpacing: 3 },
  title: { color: colors.text, fontSize: font.h1 + 6, fontWeight: '900', marginTop: 14 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  metaText: { color: colors.text, fontSize: font.small, fontWeight: '600' },
  plot: { color: colors.textDim, fontSize: font.body + 1, lineHeight: (font.body + 1) * 1.5, marginTop: 16, maxWidth: 900 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, padding: 4, borderRadius: 6, borderWidth: 2, borderColor: 'transparent' },
  moreText: { color: colors.text, fontSize: font.body, fontWeight: '700' },
});
