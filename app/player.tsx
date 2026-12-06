import { useEventListener } from 'expo';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, StyleSheet, Text, useTVEventHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/Icon';
import { Button, ChannelLogo, fmtTime, IconButton, useEpgNow } from '../src/components/ui';
import { USER_AGENT } from '../src/lib/http';
import { useApp } from '../src/state/AppContext';
import { takePlayerPayload, type PlayerPayload } from '../src/state/player';
import { colors, font, isTV, s } from '../src/theme';

function toSource(p: PlayerPayload): VideoSource {
  const uri = p.request.uri;
  const isHls = /\.m3u8(\?|$)/i.test(uri);
  return {
    uri,
    headers: { 'User-Agent': USER_AGENT },
    contentType: isHls ? 'hls' : p.request.isLive ? 'auto' : 'progressive',
    metadata: { title: p.request.title, artist: p.request.subtitle, artwork: p.request.image },
  };
}

export default function PlayerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { saveProgress, liveStream } = useApp();
  const initial = useMemo(() => takePlayerPayload(), []);
  const [payload, setPayload] = useState<PlayerPayload | null>(initial);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [overlay, setOverlay] = useState(true);
  const seekedRef = useRef(false);
  const lastSave = useRef(0);
  const overlayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isLive = !!payload?.request.isLive;
  const channels = payload?.channels;
  const channelIndex = payload?.channelIndex ?? -1;
  const currentChannel = channels && channelIndex >= 0 ? channels[channelIndex] : undefined;
  const epg = useEpgNow(currentChannel, isLive);

  const player = useVideoPlayer(initial ? toSource(initial) : null, (p) => {
    p.timeUpdateEventInterval = 5;
    p.showNowPlayingNotification = true;
    p.play();
  });

  const showOverlay = useCallback(() => {
    setOverlay(true);
    if (overlayTimer.current) clearTimeout(overlayTimer.current);
    overlayTimer.current = setTimeout(() => setOverlay(false), 5000);
  }, []);

  useEffect(() => {
    showOverlay();
    return () => {
      if (overlayTimer.current) clearTimeout(overlayTimer.current);
    };
  }, [showOverlay]);

  const persist = useCallback(
    (force = false) => {
      if (!payload?.history) return;
      const now = Date.now();
      if (!force && now - lastSave.current < 10000) return;
      lastSave.current = now;
      const duration = isLive ? 0 : player.duration || 0;
      saveProgress({
        key: payload.request.historyKey ?? `${payload.history.kind}:${payload.history.itemId}`,
        ...payload.history,
        position: isLive ? 0 : player.currentTime || 0,
        duration,
      });
    },
    [payload, player, isLive, saveProgress]
  );

  // Save once when playback starts so live channels land in "Zuletzt"
  useEffect(() => {
    if (status === 'ready') persist(true);
  }, [status, payload?.request.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => persist(true), [persist]);

  useEventListener(player, 'statusChange', ({ status: st, error }) => {
    if (st === 'readyToPlay') {
      setStatus('ready');
      setErrorMsg(null);
      if (!seekedRef.current && payload?.startAt && payload.startAt > 10) {
        seekedRef.current = true;
        player.currentTime = Math.max(0, payload.startAt - 5);
      }
    } else if (st === 'loading') setStatus('loading');
    else if (st === 'error') {
      // Second source of an episode (altStreamUrl), tried once before showing the error
      if (payload?.request.altUri && payload.request.altUri !== payload.request.uri) {
        switchTo({ ...payload, request: { ...payload.request, uri: payload.request.altUri, altUri: undefined } });
        return;
      }
      setStatus('error');
      const ext = payload?.request.uri.split('?')[0].split('.').pop()?.toLowerCase();
      const hint =
        Platform.OS === 'ios' && ext && ['mkv', 'avi', 'ts', 'flv', 'wmv'].includes(ext)
          ? `Apple-Geräte können das Format .${ext} nicht direkt abspielen. Probier eine andere Version oder stelle in den Einstellungen das Live-Format auf HLS.`
          : 'Der Stream konnte nicht geladen werden. Eventuell ist er offline oder dein Anbieter erlaubt gerade keine weitere Verbindung.';
      setErrorMsg(error?.message ? `${hint}\n\n(${error.message})` : hint);
    }
  });

  useEventListener(player, 'timeUpdate', () => persist());

  useEventListener(player, 'playToEnd', () => {
    persist(true);
    const next = payload?.next?.();
    if (next) switchTo(next);
    else if (!isLive) router.back();
  });

  const switchTo = useCallback(
    (next: PlayerPayload) => {
      persist(true);
      seekedRef.current = false;
      setStatus('loading');
      setErrorMsg(null);
      setPayload(next);
      player.replaceAsync(toSource(next)).then(() => player.play());
      showOverlay();
    },
    [player, persist, showOverlay]
  );

  const zap = useCallback(
    (dir: 1 | -1) => {
      if (!channels?.length || channelIndex < 0) return;
      const idx = (channelIndex + dir + channels.length) % channels.length;
      const ch = channels[idx];
      switchTo({
        ...payload!,
        request: liveStream(ch),
        channelIndex: idx,
        history: { kind: 'live', itemId: ch.id, title: ch.name, image: ch.logo },
      });
    },
    [channels, channelIndex, payload, liveStream, switchTo]
  );

  const retry = () => payload && switchTo({ ...payload });

  // TV remote: up/down zaps channels in live mode, any key shows the overlay
  useTVEventHandler((evt) => {
    if (!isTV || !evt) return;
    if (isLive && (evt.eventType === 'up' || evt.eventType === 'channelUp')) zap(-1);
    else if (isLive && (evt.eventType === 'down' || evt.eventType === 'channelDown')) zap(1);
    else if (evt.eventType === 'playPause' || evt.eventType === 'select') {
      if (isLive) showOverlay();
    } else showOverlay();
  });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.back();
      return true;
    });
    return () => sub.remove();
  }, [router]);

  if (!payload) {
    return (
      <View style={styles.root}>
        <Text style={styles.errorText}>Kein Stream ausgewählt.</Text>
        <Button label="Zurück" onPress={() => router.back()} />
      </View>
    );
  }

  // Live on TV uses our own overlay so up/down can zap. Everything else uses the native controls
  // (scrubbing, audio tracks, subtitles, AirPlay/PiP).
  const nativeControls = !(isTV && isLive);

  return (
    <View style={styles.root}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={nativeControls}
        contentFit="contain"
        allowsPictureInPicture={!isTV}
        fullscreenOptions={{ enable: !isTV }}
      />

      {status === 'loading' ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : null}

      {status === 'error' && errorMsg ? (
        <View style={[styles.center, styles.errorLayer]}>
          <Text style={styles.errorTitle}>Wiedergabe nicht möglich</Text>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
            <Button label="Erneut versuchen" icon="refresh" onPress={retry} hasTVPreferredFocus />
            <Button label="Zurück" variant="secondary" onPress={() => router.back()} />
          </View>
        </View>
      ) : null}

      {/* Top bar: back + title (phones/tablets) */}
      {!isTV && (overlay || status !== 'ready') ? (
        <View style={[styles.topBar, { paddingTop: insets.top + 6, paddingLeft: insets.left + 10 }]} pointerEvents="box-none">
          <IconButton name="back" onPress={() => router.back()} style={styles.roundBtn} />
          <View style={{ flex: 1, marginLeft: 10 }} pointerEvents="none">
            <Text style={styles.title} numberOfLines={1}>
              {payload.request.title}
            </Text>
            {payload.request.subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {payload.request.subtitle}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Live: channel info + zapping */}
      {isLive && currentChannel && (overlay || isTV) && status !== 'error' ? (
        <View
          style={[styles.liveBar, { paddingBottom: insets.bottom + (isTV ? s(30) : 70), opacity: overlay ? 1 : 0 }]}
          pointerEvents={overlay ? 'box-none' : 'none'}
        >
          <ChannelLogo ch={currentChannel} size={s(64)} />
          <View style={{ flex: 1, marginHorizontal: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={styles.liveDot} />
              <Text style={styles.liveLabel}>LIVE</Text>
              <Text style={styles.channelNum}>
                {channelIndex + 1}/{channels!.length}
              </Text>
            </View>
            <Text style={styles.title} numberOfLines={1}>
              {currentChannel.name}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {epg.now ? `${fmtTime(epg.now.start)}–${fmtTime(epg.now.end)}  ${epg.now.title}` : 'Keine Programminformationen'}
              {epg.next ? `   ·   Danach: ${epg.next.title}` : ''}
            </Text>
          </View>
          {!isTV && channels!.length > 1 ? (
            <View style={{ gap: 8 }}>
              <IconButton name="up" onPress={() => zap(-1)} style={styles.roundBtn} />
              <IconButton name="down" onPress={() => zap(1)} style={styles.roundBtn} />
            </View>
          ) : null}
          {isTV ? (
            <View style={{ alignItems: 'center' }}>
              <Icon name="up" size={s(18)} color={colors.textDim} />
              <Text style={styles.hint}>Sender</Text>
              <Icon name="down" size={s(18)} color={colors.textDim} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 30 },
  errorLayer: { backgroundColor: 'rgba(0,0,0,0.85)' },
  errorTitle: { color: colors.text, fontSize: font.h2, fontFamily: 'Sora_700Bold', marginBottom: 10 },
  errorText: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.body, textAlign: 'center', maxWidth: 560 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  roundBtn: { backgroundColor: 'rgba(0,0,0,0.55)' },
  title: { color: colors.text, fontSize: font.h2, fontFamily: 'Sora_700Bold' },
  subtitle: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginTop: 2 },
  liveBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: s(isTV ? 48 : 16),
    paddingTop: 40,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.live },
  liveLabel: { color: colors.text, fontSize: font.tiny, fontFamily: 'Sora_700Bold', letterSpacing: 2 },
  channelNum: { color: colors.textFaint, fontFamily: 'Manrope_400Regular', fontSize: font.tiny },
  hint: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.tiny, marginVertical: 2 },
});
