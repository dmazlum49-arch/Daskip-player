// DASKIP player — one player for live, movies and episodes (spec: docs/tvos-build/04-player.md).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoContentFit, type VideoSource } from 'expo-video';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TVEventControl,
  TVFocusGuideView,
  useTVEventHandler,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/Icon';
import { Button, ChannelLogo, Focusable, fmtTime, IconButton, useEpgNow } from '../src/components/ui';
import { useI18n } from '../src/i18n';
import { USER_AGENT } from '../src/lib/http';
import type { LiveChannel } from '../src/lib/types';
import { useApp } from '../src/state/AppContext';
import { takePlayerPayload, type PlayerPayload } from '../src/state/player';
import { black, body, colors, display, isTV, layout, primary, s, white } from '../src/theme';

const HIDE_AFTER = 3500;
const UNSUPPORTED_APPLE = ['mkv', 'avi', 'wmv', 'flv', 'ts'];

// ---------- intro ends (web: introSkip.js) ----------
const INTRO_KEY = 'daskip.introEnds.v1';
let introEnds: Record<string, number> | null = null;
async function loadIntroEnds() {
  if (!introEnds) introEnds = JSON.parse((await AsyncStorage.getItem(INTRO_KEY).catch(() => null)) || '{}');
  return introEnds!;
}
const introEndOf = (key: string) => {
  const v = Number(introEnds?.[key]);
  return Number.isFinite(v) && v > 15 ? v : 90;
};
function learnIntroEnd(key: string, from: number, to: number) {
  if (!key || !introEnds || to <= from + 15 || to > 300 || from > introEndOf(key) + 20) return;
  introEnds[key] = Math.round(to);
  AsyncStorage.setItem(INTRO_KEY, JSON.stringify(introEnds)).catch(() => {});
}

const extOf = (uri: string) => uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';

// AVPlayer cannot open raw MPEG-TS: Xtream servers deliver the same live channel as HLS.
const appleLiveUri = (uri: string) => (Platform.OS === 'ios' ? uri.replace(/\.ts(\?|$)/i, '.m3u8$1') : uri);
/** Formats the Apple player cannot open are played with VLC on iPhone / Apple TV. */
const needsVlc = (p: PlayerPayload | null, forced: boolean) =>
  Platform.OS === 'ios' && !!p && (forced || (!p.request.isLive && UNSUPPORTED_APPLE.includes(extOf(p.request.uri))));

let VLCPlayer: any = null;
function vlcComponent() {
  if (!VLCPlayer && Platform.OS === 'ios') {
    try {
      VLCPlayer = require('react-native-vlc-media-player/VLCPlayer').default;
    } catch {
      VLCPlayer = null;
    }
  }
  return VLCPlayer;
}

function toSource(p: PlayerPayload | null, vlc = false): VideoSource {
  if (!p || vlc) return null;
  const uri = p.request.isLive ? appleLiveUri(p.request.uri) : p.request.uri;
  const isHls = /\.m3u8(\?|$)/i.test(uri);
  return {
    uri,
    headers: { 'User-Agent': USER_AGENT },
    contentType: isHls ? 'hls' : p.request.isLive ? 'auto' : 'progressive',
    metadata: { title: p.request.title, artist: p.request.subtitle, artwork: p.request.image },
  };
}

const clock = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
};

type Menu = null | 'settings';

export default function PlayerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useI18n();
  const { saveProgress, liveStream, settings, catalog } = useApp();
  const initial = useMemo(() => takePlayerPayload(), []);
  const [payload, setPayload] = useState<PlayerPayload | null>(initial);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<{ title: string; text?: string } | null>(null);
  const [visible, setVisible] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState({ cur: 0, dur: 0, offset: null as number | null });
  const [scrub, setScrub] = useState<number | null>(null);
  const [fit, setFit] = useState<VideoContentFit>('contain');
  const [menu, setMenu] = useState<Menu>(null);
  const [flash, setFlash] = useState<{ ch: LiveChannel; idx: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [endCard, setEndCard] = useState<{ next: PlayerPayload | null; countdown: number | null } | null>(null);
  const [introReady, setIntroReady] = useState(false);
  const [barFocused, setBarFocused] = useState(false);
  const tvScrub = useRef<number | null>(null);
  const tvScrubTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekedRef = useRef(false);
  const lastSave = useRef(0);
  const retried = useRef(false);
  const zapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingZap = useRef<number | null>(null);
  const lastGood = useRef<PlayerPayload | null>(initial);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // VLC engine (iPhone/Apple TV, MKV & co.)
  const [vlcForced, setVlcForced] = useState(false);
  const [vlcPaused, setVlcPaused] = useState(false);
  const [vlcKey, setVlcKey] = useState(0);
  const vlcRef = useRef<any>(null);
  const vlcTime = useRef({ cur: 0, dur: 0 });
  const useVlc = needsVlc(payload, vlcForced) && !!vlcComponent();

  const isLive = !!payload?.request.isLive;
  const channels = payload?.channels;
  const channelIndex = payload?.channelIndex ?? -1;
  const currentChannel = channels && channelIndex >= 0 ? channels[channelIndex] : undefined;
  const epg = useEpgNow(currentChannel, isLive);
  const introKey = payload?.history ? (payload.history.kind === 'movie' ? `movie:${payload.history.itemId}` : payload.history.kind === 'episode' ? `series:${payload.history.seriesId ?? payload.history.itemId}` : '') : '';
  const nextPayload = useMemo(() => payload?.next?.() ?? null, [payload]);
  const categoryName = currentChannel ? catalog?.categories.live.find((c) => c.id === currentChannel.categoryId)?.name : undefined;

  const player = useVideoPlayer(toSource(initial, needsVlc(initial, false) && !!vlcComponent()), (p) => {
    p.timeUpdateEventInterval = 0.5;
    p.showNowPlayingNotification = true;
    p.keepScreenOnWhilePlaying = true;
    p.staysActiveInBackground = true;
    p.play();
  });

  // ---------- engine: expo-video or VLC ----------
  const eng = {
    get time() {
      return useVlc ? vlcTime.current.cur : player.currentTime || 0;
    },
    get duration() {
      return useVlc ? vlcTime.current.dur : player.duration || 0;
    },
    get playing() {
      return useVlc ? !vlcPaused : player.playing;
    },
    play() {
      if (useVlc) setVlcPaused(false);
      else player.play();
    },
    pause() {
      if (useVlc) setVlcPaused(true);
      else player.pause();
    },
    seekTo(sec: number) {
      const t = Math.max(0, sec);
      if (useVlc) {
        const d = vlcTime.current.dur;
        if (d > 0) vlcRef.current?.seek(Math.min(0.999, t / d));
        vlcTime.current.cur = t;
        setTime((x) => ({ ...x, cur: t }));
      } else player.currentTime = t;
    },
  };

  // ---------- controls visibility ----------
  const showControls = useCallback(
    (keep = false) => {
      setVisible(true);
      Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: true }).start();
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (!keep)
        hideTimer.current = setTimeout(() => {
          Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true }).start(({ finished }) => finished && setVisible(false));
        }, HIDE_AFTER);
    },
    [fade]
  );
  const hideControls = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true }).start(({ finished }) => finished && setVisible(false));
  }, [fade]);

  useEffect(() => {
    showControls();
    loadIntroEnds();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (zapTimer.current) clearTimeout(zapTimer.current);
      if (loadTimer.current) clearTimeout(loadTimer.current);
    };
  }, [showControls]);

  // keep controls visible while paused, on errors and with an open menu
  useEffect(() => {
    if (!playing || status === 'error' || menu || endCard) showControls(true);
    else if (visible) showControls();
  }, [playing, status, menu, endCard]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- progress ----------
  const persist = useCallback(
    (force = false, atEnd = false) => {
      if (!payload?.history) return;
      const now = Date.now();
      if (!force && now - lastSave.current < 10000) return;
      lastSave.current = now;
      const duration = isLive ? 0 : eng.duration;
      saveProgress({
        key: payload.request.historyKey ?? `${payload.history.kind}:${payload.history.itemId}`,
        ...payload.history,
        position: isLive ? 0 : atEnd ? duration : eng.time,
        duration,
      });
    },
    [payload, isLive, saveProgress, useVlc] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    if (status === 'ready') persist(true);
  }, [status, payload?.request.uri]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => persist(true), [persist]);

  // ---------- errors ----------
  const describeError = useCallback(
    (message?: string) => {
      const ext = extOf(payload?.request.uri ?? '');
      if (Platform.OS === 'ios' && !isLive && UNSUPPORTED_APPLE.includes(ext) && !vlcComponent()) return { title: t('player.formatTitle'), text: t('player.formatText', { ext: ext.toUpperCase() }) };
      const m = String(message ?? '');
      if (/-1009|offline|network/i.test(m)) return { title: t('player.noNet') };
      if (/-1001|timed out|timeout/i.test(m)) return { title: t('player.timeout') };
      if (/403|404|forbidden|not found/i.test(m)) return { title: t('player.denied') };
      if (/-11828|format|codec|unsupported/i.test(m)) return { title: t('player.formatTitle'), text: t('player.formatText', { ext: ext.toUpperCase() || '?' }) };
      return { title: isLive ? t('player.noResponse') : t('player.error') };
    },
    [payload, isLive, t]
  );

  const switchTo = useCallback(
    (next: PlayerPayload) => {
      persist(true);
      seekedRef.current = false;
      retried.current = false;
      setStatus('loading');
      setErrorMsg(null);
      setEndCard(null);
      setIntroReady(false);
      setVlcForced(false);
      setVlcPaused(false);
      vlcTime.current = { cur: 0, dur: 0 };
      setVlcKey((k) => k + 1);
      setPayload(next);
      const vlc = needsVlc(next, false) && !!vlcComponent();
      if (vlc) player.pause();
      player.replaceAsync(toSource(next, vlc)).then(() => !vlc && player.play());
    },
    [player, persist]
  );

  const fail = useCallback(
    (message?: string) => {
      // 1) second source of an episode, 2) one automatic reconnect for live, 3) zap fallback, 4) message
      if (payload?.request.altUri && payload.request.altUri !== payload.request.uri) {
        switchTo({ ...payload, request: { ...payload.request, uri: payload.request.altUri, altUri: undefined } });
        return;
      }
      if (isLive && !retried.current && !pendingZap.current) {
        retried.current = true;
        player.replaceAsync(toSource(payload!)).then(() => player.play());
        return;
      }
      // Apple player gave up: let VLC try the original address
      if (Platform.OS === 'ios' && !useVlc && vlcComponent()) {
        player.pause();
        setStatus('loading');
        setVlcForced(true);
        setVlcKey((k) => k + 1);
        return;
      }
      if (isLive && lastGood.current && lastGood.current.request.uri !== payload?.request.uri) {
        const back = lastGood.current;
        setNotice(t('player.zapFailed', { name: back.request.title }));
        setTimeout(() => setNotice(null), 3000);
        switchTo(back);
        return;
      }
      setStatus('error');
      setErrorMsg(describeError(message));
    },
    [payload, isLive, player, switchTo, describeError, t, useVlc]
  );


  // loading watchdog: live 12 s
  useEffect(() => {
    if (loadTimer.current) clearTimeout(loadTimer.current);
    if (status === 'loading') loadTimer.current = setTimeout(() => fail('timeout'), isLive ? 12000 : 30000);
  }, [status, payload?.request.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- player events ----------
  useEventListener(player, 'statusChange', ({ status: st, error }) => {
    if (useVlc) return;
    if (st === 'readyToPlay') {
      setStatus('ready');
      setErrorMsg(null);
      lastGood.current = payload;
      if (!seekedRef.current && payload?.startAt && payload.startAt > 10) {
        seekedRef.current = true;
        player.currentTime = Math.max(0, payload.startAt - 2);
      }
      setTimeout(() => setIntroReady(true), 2000);
    } else if (st === 'loading') setStatus('loading');
    else if (st === 'error') fail(error?.message);
  });

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (useVlc) return;
    setPlaying(isPlaying);
    if (!isPlaying) persist(true);
  });

  useEventListener(player, 'timeUpdate', ({ currentTime, currentOffsetFromLive }) => {
    if (useVlc) return;
    setTime({ cur: currentTime, dur: player.duration || 0, offset: currentOffsetFromLive ?? null });
    persist();
    // Up next: the end card appears 20 s before the end when the next episode is known
    if (!isLive && nextPayload && player.duration > 60 && player.duration - currentTime <= 20 && !endCard) {
      setEndCard({ next: nextPayload, countdown: settings.autoNext === false ? null : 15 });
    }
  });

  useEventListener(player, 'playToEnd', () => {
    if (useVlc) return;
    persist(true, true);
    if (isLive) return;
    setEndCard((e) => e ?? { next: nextPayload, countdown: nextPayload && settings.autoNext !== false ? 15 : null });
  });

  // End card countdown
  useEffect(() => {
    if (!endCard || endCard.countdown === null) return;
    if (endCard.countdown <= 0) {
      if (endCard.next) switchTo(endCard.next);
      return;
    }
    const tm = setTimeout(() => setEndCard((e) => (e && e.countdown !== null ? { ...e, countdown: e.countdown - 1 } : e)), 1000);
    return () => clearTimeout(tm);
  }, [endCard, switchTo]);

  // ---------- actions ----------
  const togglePlay = () => {
    if (eng.playing) eng.pause();
    else eng.play();
    showControls();
  };
  const seekBy = (sec: number) => {
    const from = eng.time;
    if (useVlc) eng.seekTo(from + sec);
    else player.seekBy(sec);
    if (introKey) learnIntroEnd(introKey, from, from + sec);
    showControls();
  };
  const seekTo = (sec: number) => {
    const from = eng.time;
    eng.seekTo(sec);
    if (introKey) learnIntroEnd(introKey, from, sec);
  };
  const goLive = () => {
    if (time.offset && time.offset > 0) player.seekBy(time.offset);
  };

  // Zapping: no wrap at the ends, load after 600 ms without further zapping
  const zap = useCallback(
    (dir: 1 | -1) => {
      if (!channels?.length) return;
      const from = pendingZap.current ?? channelIndex;
      const idx = from + dir;
      if (idx < 0 || idx >= channels.length) return;
      pendingZap.current = idx;
      setFlash({ ch: channels[idx], idx });
      if (zapTimer.current) clearTimeout(zapTimer.current);
      zapTimer.current = setTimeout(() => {
        const ch = channels[idx];
        pendingZap.current = null;
        switchTo({ ...payload!, request: liveStream(ch), channelIndex: idx, history: { kind: 'live', itemId: ch.id, title: ch.name, image: ch.logo } });
        setTimeout(() => setFlash((f) => (f?.idx === idx ? null : f)), 2000);
      }, 600);
    },
    [channels, channelIndex, payload, liveStream, switchTo]
  );

  const leave = useCallback(() => {
    persist(true);
    eng.pause();
    router.back();
  }, [persist, player, router]);

  // ---------- remote / back ----------
  useEffect(() => {
    if (isTV) TVEventControl?.enableTVMenuKey?.();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menu) setMenu(null);
      else if (!visible && status !== 'error') showControls();
      else leave();
      return true;
    });
    return () => {
      sub.remove();
      if (isTV) TVEventControl?.disableTVMenuKey?.();
    };
  }, [menu, visible, status, showControls, leave]);

  // TV: scrubbing on the focused seek bar — collect presses, seek once after a short pause
  const tvScrubBy = (sec: number) => {
    const d = eng.duration;
    if (!(d > 0)) return;
    const base = tvScrub.current ?? eng.time;
    const target = Math.min(Math.max(0, base + sec), Math.max(0, d - 1));
    tvScrub.current = target;
    setScrub(target / d);
    showControls();
    if (tvScrubTimer.current) clearTimeout(tvScrubTimer.current);
    tvScrubTimer.current = setTimeout(() => {
      const to = tvScrub.current;
      tvScrub.current = null;
      setScrub(null);
      if (to !== null) seekTo(to);
      showControls();
    }, 700);
  };
  useEffect(() => () => {
    if (tvScrubTimer.current) clearTimeout(tvScrubTimer.current);
  }, []);

  useTVEventHandler((evt) => {
    if (!isTV || !evt || menu || endCard) return;
    const type = evt.eventType;
    if (type === 'focus' || type === 'blur') return;
    if (type === 'playPause') return togglePlay();
    if (visible) {
      if (!isLive && barFocused) {
        if (type === 'left' || type === 'swipeLeft') return tvScrubBy(-10);
        if (type === 'right' || type === 'swipeRight') return tvScrubBy(10);
        if (type === 'longLeft') return tvScrubBy(-60);
        if (type === 'longRight') return tvScrubBy(60);
      }
      showControls();
      return;
    }
    // controls hidden: the remote acts directly
    if (type === 'select') {
      if (showIntro) return seekTo(introEnd);
      if (showUpNext && nextPayload) return switchTo(nextPayload);
      return showControls();
    }
    if (isLive && (type === 'up' || type === 'swipeUp')) return zap(-1);
    if (isLive && (type === 'down' || type === 'swipeDown')) return zap(1);
    if (!isLive && (type === 'left' || type === 'longLeft')) return seekBy(type === 'longLeft' ? -60 : -10);
    if (!isLive && (type === 'right' || type === 'longRight')) return seekBy(type === 'longRight' ? 60 : 10);
    if (type === 'up' || type === 'down' || type === 'menu') showControls();
  });

  // phone: tap toggles controls, vertical swipe zaps live channels
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => isLive && Math.abs(g.dy) > 30 && Math.abs(g.dy) > Math.abs(g.dx) * 2,
        onPanResponderRelease: (_e, g) => {
          if (g.dy < -60) zap(1);
          else if (g.dy > 60) zap(-1);
        },
      }),
    [isLive, zap]
  );

  // ---------- seek bar ----------
  const barWidth = width - layout.padX * 2;
  const seekPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !isLive && time.dur > 0,
        onMoveShouldSetPanResponder: () => !isLive && time.dur > 0,
        onPanResponderGrant: (e) => {
          showControls(true);
          setScrub(Math.min(1, Math.max(0, e.nativeEvent.locationX / barWidth)));
        },
        onPanResponderMove: (e) => setScrub(Math.min(1, Math.max(0, e.nativeEvent.locationX / barWidth))),
        onPanResponderRelease: () => {
          setScrub((v) => {
            if (v !== null) seekTo(v * eng.duration);
            return null;
          });
          showControls();
        },
      }),
    [isLive, time.dur, barWidth, player] // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!payload) {
    return (
      <View style={styles.root}>
        <Text style={[body(14), { color: colors.muted, textAlign: 'center' }]}>{t('common.notFound')}</Text>
        <Button label={t('common.back')} onPress={() => router.back()} style={{ alignSelf: 'center', marginTop: 16 }} />
      </View>
    );
  }

  const dur = time.dur;
  const pos = scrub !== null ? scrub * dur : time.cur;
  const progress = dur > 0 ? pos / dur : 0;
  const behindLive = isLive && (time.offset ?? 0) > 15;
  const introEnd = introKey ? introEndOf(introKey) : 0;
  const showIntro = !isLive && settings.introButton !== false && introReady && dur > 240 && time.cur < introEnd - 2 && time.cur > 1 && !endCard;
  const showUpNext = !isLive && !!nextPayload && dur > 0 && time.cur / dur >= 0.9 && !endCard;
  const subtitleLine = isLive ? [categoryName, t('player.live')].filter(Boolean).join(' · ') : payload.request.subtitle;

  return (
    <View style={styles.root} {...pan.panHandlers}>
      {useVlc ? (
        <VlcView
          key={vlcKey}
          refObj={vlcRef}
          uri={payload.request.uri}
          paused={vlcPaused}
          fit={fit}
          startAt={payload.startAt}
          onReady={(dur) => {
            vlcTime.current.dur = dur;
            setStatus('ready');
            setErrorMsg(null);
            setPlaying(true);
            lastGood.current = payload;
            setTimeout(() => setIntroReady(true), 2000);
          }}
          onTime={(cur, dur) => {
            vlcTime.current = { cur, dur };
            setTime({ cur, dur, offset: null });
            persist();
            if (!isLive && nextPayload && dur > 60 && dur - cur <= 20 && !endCard) setEndCard({ next: nextPayload, countdown: settings.autoNext === false ? null : 15 });
          }}
          onPausedChange={(p) => setPlaying(!p)}
          onEnd={() => {
            persist(true, true);
            if (!isLive) setEndCard((e) => e ?? { next: nextPayload, countdown: nextPayload && settings.autoNext !== false ? 15 : null });
          }}
          onError={() => {
            setStatus('error');
            setErrorMsg({ title: isLive ? t('player.noResponse') : t('player.error') });
          }}
        />
      ) : (
        <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit={fit} allowsPictureInPicture={!isTV} />
      )}

      {/* tap layer */}
      {!isTV ? <Pressable style={StyleSheet.absoluteFill} onPress={() => (visible ? hideControls() : showControls())} /> : null}

      {status === 'loading' && !errorMsg ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[body(13), { color: white(0.6), marginTop: 12 }]}>{t('player.loading')}</Text>
        </View>
      ) : null}

      {/* controls */}
      {visible ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} pointerEvents="box-none">
          <LinearGradient colors={[black(0.75), 'transparent']} style={[styles.shade, { top: 0 }]} pointerEvents="none" />
          <LinearGradient colors={['transparent', black(0.8)]} style={[styles.shade, { bottom: 0 }]} pointerEvents="none" />

          <Guide style={[styles.top, { paddingTop: insets.top + (isTV ? s(30) : 8), paddingLeft: insets.left + layout.padX - 8, paddingRight: insets.right + layout.padX - 8 }]}>
            <IconButton name="back" onPress={leave} variant="filled" accessibilityLabel={t('common.back')} />
            <View style={{ flex: 1, marginLeft: 12 }} pointerEvents="none">
              <Text style={[display(isTV ? 20 : 16, 600), { color: '#fff' }]} numberOfLines={1}>
                {payload.request.title}
              </Text>
              {subtitleLine ? (
                <Text style={[body(12), { color: white(0.55), marginTop: 2 }]} numberOfLines={1}>
                  {subtitleLine}
                </Text>
              ) : null}
              {isLive && epg.now ? (
                <Text style={[body(11.5), { color: white(0.45), marginTop: 2 }]} numberOfLines={1}>
                  {fmtTime(epg.now.start)}–{fmtTime(epg.now.end)} {epg.now.title}
                </Text>
              ) : null}
            </View>
            <IconButton name="settings" variant="filled" onPress={() => setMenu('settings')} accessibilityLabel={t('player.settings')} />
          </Guide>

          {status !== 'error' ? (
            <Guide style={styles.middle}>
              {!isLive || time.offset !== null ? (
                <Focusable onPress={() => seekBy(-10)} style={styles.skip} focusedStyle={{ backgroundColor: white(0.22) }} accessibilityLabel={t('player.back10')}>
                  <Icon name="back" size={s(22)} color="#fff" />
                  <Text style={[body(10, 700), { color: '#fff' }]}>10</Text>
                </Focusable>
              ) : null}
              <Focusable onPress={togglePlay} style={styles.playBtn} focusedStyle={{ backgroundColor: white(0.24) }} hasTVPreferredFocus accessibilityLabel={playing ? t('player.pause') : t('player.play')}>
                {playing ? (
                  <View style={{ flexDirection: 'row', gap: s(8) }}>
                    <View style={styles.pauseBar} />
                    <View style={styles.pauseBar} />
                  </View>
                ) : (
                  <Icon name="play" size={s(32)} color="#fff" />
                )}
              </Focusable>
              {!isLive || time.offset !== null ? (
                <Focusable onPress={() => seekBy(10)} style={styles.skip} focusedStyle={{ backgroundColor: white(0.22) }} accessibilityLabel={t('player.fwd10')}>
                  <Icon name="chevronRight" size={s(22)} color="#fff" />
                  <Text style={[body(10, 700), { color: '#fff' }]}>10</Text>
                </Focusable>
              ) : null}
            </Guide>
          ) : null}

          <View style={[styles.bottom, { paddingBottom: insets.bottom + (isTV ? s(40) : 16) }]} pointerEvents="box-none">
            {isLive ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Focusable onPress={goLive} style={styles.livePill} focusedStyle={{ borderColor: colors.primary }}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: behindLive ? white(0.4) : colors.live }} />
                  <Text style={[body(11, 800), { color: '#fff', letterSpacing: 1.2 }]}>{t('player.live')}</Text>
                </Focusable>
                {behindLive ? <Text style={[body(12, 600), { color: white(0.6) }]}>{t('player.behindLive')} · −{clock(time.offset ?? 0)}</Text> : null}
                {channels && channels.length > 1 && !isTV ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginLeft: 'auto' }}>
                    <IconButton name="up" variant="filled" onPress={() => zap(-1)} />
                    <IconButton name="down" variant="filled" onPress={() => zap(1)} />
                  </View>
                ) : null}
              </View>
            ) : (
              <>
                {scrub !== null ? (
                  <View style={[styles.bubble, { left: Math.min(barWidth - 60, Math.max(0, scrub * barWidth - 30)) + layout.padX }]} pointerEvents="none">
                    <Text style={[body(14, 600), { color: '#fff', fontVariant: ['tabular-nums'] }]}>{clock(pos)}</Text>
                  </View>
                ) : null}
                {isTV ? (
                  <Guide>
                    <Focusable
                      onPress={togglePlay}
                      onFocus={() => {
                        setBarFocused(true);
                        showControls();
                      }}
                      onBlur={() => setBarFocused(false)}
                      style={styles.barTouch}
                      accessibilityLabel={t('player.seek')}
                    >
                      <View style={[styles.barTrack, barFocused && styles.barTrackFocused]}>
                        <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
                        <View style={[styles.barKnob, barFocused && styles.barKnobFocused, { left: `${progress * 100}%` }]} />
                      </View>
                    </Focusable>
                  </Guide>
                ) : (
                <View style={styles.barTouch} {...seekPan.panHandlers}>
                  <View style={styles.barTrack}>
                    <View style={[styles.barBuffer, { width: `${Math.min(100, dur ? ((useVlc ? 0 : player.bufferedPosition || 0) / dur) * 100 : 0)}%` }]} />
                    <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
                    <View style={[styles.barKnob, { left: `${progress * 100}%` }]} />
                  </View>
                </View>
                )}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={[body(12.5, 500), styles.timeText]}>{clock(pos)}</Text>
                  <Text style={[body(12.5, 500), styles.timeText]}>−{clock(Math.max(0, dur - pos))}</Text>
                </View>
              </>
            )}
          </View>
        </Animated.View>
      ) : null}

      {/* skip intro / up next */}
      {showIntro ? (
        <View style={[styles.cornerAction, { bottom: insets.bottom + (visible ? s(110) : s(40)) }]}>
          <Focusable onPress={() => seekTo(introEnd)} hasTVPreferredFocus={isTV} style={styles.skipIntro} focusedStyle={styles.skipIntroFocused} accessibilityLabel={t('player.skipIntro')}>
            {(focused) => (
              <>
                <Text style={[body(isTV ? 20 : 15, 700), { color: focused ? colors.onPrimary : '#fff' }]}>{t('player.skipIntro')}</Text>
                <Icon name="chevronRight" size={s(isTV ? 22 : 18)} color={focused ? colors.onPrimary : '#fff'} strokeWidth={2.6} />
              </>
            )}
          </Focusable>
        </View>
      ) : showUpNext && nextPayload ? (
        <View style={[styles.cornerAction, { bottom: insets.bottom + (visible ? s(110) : s(40)) }]}>
          <View style={styles.upNext}>
            <Text style={[body(9.5, 800), { color: colors.primary, letterSpacing: 1.6 }]}>{t('player.upNext').toUpperCase()}</Text>
            <Text style={[body(13, 600), { color: '#fff', marginTop: 4, maxWidth: s(260) }]} numberOfLines={1}>
              {nextPayload.request.subtitle}
            </Text>
            <Button label={t('detail.play')} icon="play" compact hasTVPreferredFocus={isTV} onPress={() => switchTo(nextPayload)} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
          </View>
        </View>
      ) : null}

      {/* channel flash */}
      {flash ? (
        <View style={[styles.flash, { top: insets.top + s(isTV ? 60 : 70) }]} pointerEvents="none">
          <ChannelLogo ch={flash.ch} size={s(48)} />
          <View>
            <Text style={[display(16, 600), { color: '#fff' }]} numberOfLines={1}>
              {flash.idx + 1}. {flash.ch.name}
            </Text>
            <Text style={[body(12), { color: white(0.55) }]} numberOfLines={1}>
              {catalog?.categories.live.find((c) => c.id === flash.ch.categoryId)?.name ?? ''}
            </Text>
          </View>
        </View>
      ) : null}
      {notice ? (
        <View style={[styles.flash, { top: insets.top + s(isTV ? 60 : 70) }]} pointerEvents="none">
          <Icon name="info" size={s(18)} color={colors.warning} />
          <Text style={[body(13), { color: '#fff' }]}>{notice}</Text>
        </View>
      ) : null}

      {/* error */}
      {status === 'error' && errorMsg ? (
        <View style={[styles.center, styles.errorLayer]}>
          <View style={styles.errorCard}>
            <Icon name="info" size={s(32)} color={colors.warning} />
            <Text style={[display(isTV ? 22 : 18, 700), { color: '#fff', marginTop: 14, textAlign: 'center' }]}>{errorMsg.title}</Text>
            {errorMsg.text ? <Text style={[body(13.5), { color: white(0.55), marginTop: 8, textAlign: 'center' }]}>{errorMsg.text}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <Button
                label={t('player.retry')}
                icon="refresh"
                hasTVPreferredFocus
                onPress={() => {
                  retried.current = false;
                  switchTo({ ...payload });
                }}
              />
              <Button label={t('common.back')} variant="secondary" onPress={leave} />
            </View>
          </View>
        </View>
      ) : null}

      {/* end card */}
      {endCard ? (
        <View style={[styles.center, { backgroundColor: black(0.65) }]}>
          <View style={styles.endCard}>
            <Text style={[body(10.5, 800), { color: endCard.next ? colors.primary : white(0.5), letterSpacing: 1.8 }]}>
              {(endCard.next ? t('player.upNext') : t('player.ended')).toUpperCase()}
            </Text>
            {endCard.next ? (
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, alignItems: 'center' }}>
                {endCard.next.request.image ? (
                  <Image source={{ uri: endCard.next.request.image }} style={styles.endThumb} contentFit="cover" />
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text style={[display(isTV ? 22 : 17, 700), { color: '#fff' }]} numberOfLines={2}>
                    {endCard.next.request.subtitle}
                  </Text>
                  <Text style={[body(12.5), { color: white(0.45), marginTop: 4 }]} numberOfLines={1}>
                    {endCard.next.request.title}
                  </Text>
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
              {endCard.next ? <Button label={t('series.nextEpisode')} icon="play" hasTVPreferredFocus onPress={() => switchTo(endCard.next!)} /> : null}
              <Button
                label={t('series.watchAgain')}
                variant="secondary"
                onPress={() => {
                  setEndCard(null);
                  eng.seekTo(0);
                  eng.play();
                }}
              />
              <Button label={t('common.back')} variant="secondary" onPress={leave} />
            </View>
            {endCard.countdown !== null && endCard.next ? (
              <Pressable onPress={() => setEndCard((e) => (e ? { ...e, countdown: null } : e))}>
                <Text style={[body(12.5), { color: white(0.35), marginTop: 14 }]}>{t('player.startsIn', { n: endCard.countdown })}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* settings menu */}
      {menu === 'settings' ? <SettingsMenu player={player} isLive={isLive || useVlc} fit={fit} setFit={setFit} onClose={() => setMenu(null)} /> : null}
    </View>
  );
}

function VlcView({
  refObj,
  uri,
  paused,
  fit,
  startAt,
  onReady,
  onTime,
  onPausedChange,
  onEnd,
  onError,
}: {
  refObj: React.MutableRefObject<any>;
  uri: string;
  paused: boolean;
  fit: VideoContentFit;
  startAt?: number;
  onReady: (durationSec: number) => void;
  onTime: (cur: number, dur: number) => void;
  onPausedChange: (paused: boolean) => void;
  onEnd: () => void;
  onError: () => void;
}) {
  const Comp = vlcComponent();
  const ready = useRef(false);
  const lastTick = useRef(0);
  if (!Comp) return null;
  return (
    <Comp
      ref={refObj}
      style={StyleSheet.absoluteFill}
      source={{ uri, initType: 2, initOptions: ['--network-caching=1500', `--http-user-agent=${USER_AGENT}`] }}
      autoplay
      paused={paused}
      resizeMode={fit === 'fill' ? 'fill' : fit === 'cover' ? 'cover' : 'contain'}
      playInBackground={false}
      onPlaying={(e: any) => {
        if (!ready.current) {
          ready.current = true;
          const dur = (e?.duration ?? 0) / 1000;
          onReady(dur);
          if (startAt && startAt > 10 && dur > 0) refObj.current?.seek(Math.min(0.99, (startAt - 2) / dur));
        }
        onPausedChange(false);
      }}
      onPaused={() => onPausedChange(true)}
      onProgress={(e: any) => {
        const now = Date.now();
        if (now - lastTick.current < 450) return;
        lastTick.current = now;
        onTime((e?.currentTime ?? 0) / 1000, (e?.duration ?? 0) / 1000);
      }}
      onEnd={onEnd}
      onError={onError}
    />
  );
}

function SettingsMenu({
  player,
  isLive,
  fit,
  setFit,
  onClose,
}: {
  player: ReturnType<typeof useVideoPlayer>;
  isLive: boolean;
  fit: VideoContentFit;
  setFit: (f: VideoContentFit) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [, force] = useState(0);
  const audio = player.availableAudioTracks ?? [];
  const subs = player.availableSubtitleTracks ?? [];
  const Opt = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
    <Focusable
      onPress={() => {
        onPress();
        force((n) => n + 1);
      }}
      style={[styles.opt, active && { backgroundColor: primary(0.16) }]}
      focusedStyle={{ borderColor: primary(0.6) }}
    >
      <Text style={[body(13, 600), { color: active ? colors.primary : white(0.8) }]} numberOfLines={1}>
        {label}
      </Text>
    </Focusable>
  );
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={{ marginTop: 16 }}>
      <Text style={[body(10.5, 800), { color: white(0.45), letterSpacing: 1.4, marginBottom: 8 }]}>{title.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
  return (
    <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: black(0.5), justifyContent: 'flex-end' }]} onPress={onClose}>
      <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]} onPress={() => {}}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[display(17, 600), { color: '#fff' }]}>{t('player.settings')}</Text>
          <IconButton name="close" onPress={onClose} />
        </View>
        <ScrollView style={{ maxHeight: 420 }}>
          {audio.length > 1 ? (
            <Section title={t('player.audio')}>
              {audio.map((a, i) => (
                <Opt key={`${a.id ?? i}`} label={a.label || a.language || `#${i + 1}`} active={player.audioTrack?.id === a.id && player.audioTrack?.language === a.language} onPress={() => (player.audioTrack = a)} />
              ))}
            </Section>
          ) : null}
          {subs.length ? (
            <Section title={t('player.subtitles')}>
              <Opt label={t('player.off')} active={!player.subtitleTrack} onPress={() => (player.subtitleTrack = null)} />
              {subs.map((x, i) => (
                <Opt key={`${x.id ?? i}`} label={x.label || x.language || `#${i + 1}`} active={player.subtitleTrack?.id === x.id && player.subtitleTrack?.language === x.language} onPress={() => (player.subtitleTrack = x)} />
              ))}
            </Section>
          ) : null}
          <Section title={t('player.aspect')}>
            {(['contain', 'cover', 'fill'] as VideoContentFit[]).map((f) => (
              <Opt key={f} label={t(`player.aspect.${f}`)} active={fit === f} onPress={() => setFit(f)} />
            ))}
          </Section>
          {!isLive ? (
            <Section title={t('player.speed')}>
              {[0.75, 1, 1.25, 1.5].map((r) => (
                <Opt key={r} label={`${String(r).replace('.', ',')}×`} active={Math.abs(player.playbackRate - r) < 0.01} onPress={() => (player.playbackRate = r)} />
              ))}
            </Section>
          ) : null}
        </ScrollView>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24 },
  shade: { position: 'absolute', left: 0, right: 0, height: '24%' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center' },
  middle: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s(isTV ? 70 : 44) },
  skip: { width: s(isTV ? 70 : 56), height: s(isTV ? 70 : 56), borderRadius: 999, backgroundColor: white(0.1), alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: s(isTV ? 90 : 72), height: s(isTV ? 90 : 72), borderRadius: 999, backgroundColor: white(0.14), alignItems: 'center', justifyContent: 'center' },
  pauseBar: { width: s(7), height: s(26), borderRadius: 3, backgroundColor: '#fff' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: layout.padX },
  barTouch: { paddingVertical: 12 },
  barTrack: { height: 5, borderRadius: 3, backgroundColor: white(0.25) },
  barTrackFocused: { height: 9, borderRadius: 5, backgroundColor: white(0.35) },
  barKnobFocused: { top: -3, transform: [{ scale: 1.6 }], backgroundColor: colors.primary },
  barBuffer: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: white(0.15) },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: colors.primary },
  barKnob: { position: 'absolute', top: -5, width: 15, height: 15, marginLeft: -7, borderRadius: 8, backgroundColor: '#fff' },
  bubble: { position: 'absolute', bottom: 80, backgroundColor: black(0.85), borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  timeText: { color: white(0.8), fontVariant: ['tabular-nums'] },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 999, backgroundColor: white(0.1), borderWidth: 1.5, borderColor: 'transparent' },
  cornerAction: { position: 'absolute', right: layout.padX },
  skipIntro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(10),
    paddingHorizontal: isTV ? s(34) : 22,
    paddingVertical: isTV ? s(18) : 13,
    borderRadius: isTV ? s(14) : 12,
    borderWidth: isTV ? 3 : 2,
    borderColor: colors.primary,
    backgroundColor: black(0.72),
  },
  skipIntroFocused: { backgroundColor: colors.primary, borderColor: '#fff', transform: [{ scale: 1.06 }] },
  upNext: { backgroundColor: black(0.85), borderRadius: 18, padding: 14, borderWidth: 1, borderColor: white(0.1) },
  flash: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: black(0.85), borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, maxWidth: '86%' },
  errorLayer: { backgroundColor: black(0.85) },
  errorCard: { maxWidth: s(560), alignItems: 'center' },
  endCard: { width: '100%', maxWidth: s(880), backgroundColor: 'rgba(17,17,19,0.92)', borderRadius: s(26), padding: s(isTV ? 32 : 20), borderWidth: 1, borderColor: white(0.08) },
  endThumb: { width: s(isTV ? 256 : 128), height: s(isTV ? 144 : 72), borderRadius: s(14) },
  sheet: { backgroundColor: colors.elevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderWidth: 1, borderColor: white(0.08) },
  opt: { paddingHorizontal: 14, height: 38, borderRadius: 999, backgroundColor: white(0.06), justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
});

// TV: a focus guide per control row, so up/down always lands on a button (and returns to the last one used)
function Guide({ style, children }: { style?: any; children: React.ReactNode }) {
  if (!isTV || !TVFocusGuideView) {
    return (
      <View style={style} pointerEvents="box-none">
        {children}
      </View>
    );
  }
  return (
    <TVFocusGuideView autoFocus style={style}>
      {children}
    </TVFocusGuideView>
  );
}
