import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { prepareCatalog, type PreparedCatalog } from '../lib/catalog';
import { createLimiter, fetchText, friendlyError } from '../lib/http';
import { buildCatalogFromM3U } from '../lib/m3u';
import { clearCachedCatalog, DEFAULT_SETTINGS, readCachedCatalog, storage, writeCachedCatalog, type Settings } from '../lib/storage';
import type { AccountInfo, Catalog, EpgEntry, Episode, HistoryEntry, LiveChannel, Movie, MovieInfo, Series, SeriesInfo, Source } from '../lib/types';
import { currentAndNext, parseXmltv } from '../lib/xmltv';
import * as xtream from '../lib/xtream';

const ADULT = /\b(adult|xxx|18\+|\+18|porn|erotic|erotik|for adults)\b/i;

function filterAdult(c: Catalog): Catalog {
  const bad = {
    live: new Set(c.categories.live.filter((x) => ADULT.test(x.rawName)).map((x) => x.id)),
    movie: new Set(c.categories.movie.filter((x) => ADULT.test(x.rawName)).map((x) => x.id)),
    series: new Set(c.categories.series.filter((x) => ADULT.test(x.rawName)).map((x) => x.id)),
  };
  return {
    ...c,
    categories: {
      live: c.categories.live.filter((x) => !bad.live.has(x.id)),
      movie: c.categories.movie.filter((x) => !bad.movie.has(x.id)),
      series: c.categories.series.filter((x) => !bad.series.has(x.id)),
    },
    live: c.live.filter((x) => !bad.live.has(x.categoryId)),
    movies: c.movies.filter((x) => !bad.movie.has(x.categoryId)),
    series: c.series.filter((x) => !bad.series.has(x.categoryId)),
  };
}

export type StreamRequest = {
  uri: string;
  isLive: boolean;
  title: string;
  subtitle?: string;
  image?: string;
  historyKey?: string;
};

type Ctx = {
  booting: boolean;
  source: Source | null;
  catalog: PreparedCatalog | null;
  loadingLabel: string | null;
  error: string | null;
  account: AccountInfo | null;
  settings: Settings;
  favorites: Set<string>;
  history: HistoryEntry[];
  login: (src: Source) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  toggleFavorite: (key: string) => void;
  updateSettings: (s: Partial<Settings>) => void;
  saveProgress: (e: Omit<HistoryEntry, 'updatedAt'>) => void;
  removeHistory: (key: string) => void;
  getMovieInfo: (m: Movie) => Promise<MovieInfo>;
  getSeriesInfo: (s: Series) => Promise<SeriesInfo>;
  getEpg: (ch: LiveChannel) => Promise<EpgEntry[]>;
  liveStream: (ch: LiveChannel) => StreamRequest;
  movieStream: (m: Movie) => StreamRequest;
  episodeStream: (s: Series, ep: Episode) => StreamRequest;
};

const AppContext = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppContext);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export const favKey = (item: { kind: string; id: string }) => `${item.kind}:${item.id}`;

const epgLimiter = createLimiter(4);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [source, setSource] = useState<Source | null>(null);
  const [rawCatalog, setRawCatalog] = useState<Catalog | null>(null);
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const xmltvRef = useRef<{ data: Map<string, EpgEntry[]>; at: number } | null>(null);
  const epgCache = useRef(new Map<string, { at: number; list: EpgEntry[] }>());
  const infoCache = useRef(new Map<string, any>());

  const catalog = useMemo(() => {
    if (!rawCatalog) return null;
    return prepareCatalog(settings.hideAdult ? filterAdult(rawCatalog) : rawCatalog);
  }, [rawCatalog, settings.hideAdult]);

  // Loads the catalog. For M3U playlists the EPG address from the playlist header is adopted.
  const fetchCatalog = useCallback(async (src: Source): Promise<{ catalog: Catalog; source: Source }> => {
    if (src.type === 'xtream') {
      xtream.authenticate(src).then(setAccount).catch(() => {});
      return { catalog: await xtream.loadCatalog(src, setLoadingLabel), source: src };
    }
    setLoadingLabel('Playlist wird geladen …');
    const text = await fetchText(src.url, { timeoutMs: 120000 });
    if (!text.includes('#EXTINF')) throw new Error('Das ist keine gültige M3U-Playlist.');
    setLoadingLabel('Wird aufbereitet …');
    const { catalog: c, epgUrl } = buildCatalogFromM3U(text);
    return { catalog: c, source: !src.epgUrl && epgUrl ? { ...src, epgUrl } : src };
  }, []);

  const applySource = useCallback((next: Source) => {
    setSource(next);
    storage.setSource(next);
  }, []);

  // Boot: restore everything, show cached catalog immediately, refresh in background if stale.
  useEffect(() => {
    (async () => {
      const [src, favs, hist, st, cached] = await Promise.all([
        storage.getSource(),
        storage.getFavorites(),
        storage.getHistory(),
        storage.getSettings(),
        readCachedCatalog(),
      ]);
      setFavorites(new Set(favs));
      setHistory(hist);
      setSettings(st);
      setSource(src);
      if (src && cached) setRawCatalog(cached);
      setBooting(false);
      if (!src) return;
      if (src.type === 'xtream') xtream.authenticate(src).then(setAccount).catch(() => {});
      const stale = !cached || Date.now() - cached.loadedAt > st.autoRefreshHours * 3600_000;
      if (stale) {
        try {
          const fresh = await fetchCatalog(src);
          if (fresh.source !== src) applySource(fresh.source);
          setRawCatalog(fresh.catalog);
          writeCachedCatalog(fresh.catalog);
          setError(null);
        } catch (e) {
          if (!cached) setError(friendlyError(e));
        } finally {
          setLoadingLabel(null);
        }
      }
    })();
  }, [fetchCatalog, applySource]);

  const login = useCallback(
    async (src: Source) => {
      setError(null);
      setLoadingLabel('Verbindung wird geprüft …');
      try {
        if (src.type === 'xtream') {
          const acc = await xtream.authenticate(src);
          setAccount(acc);
        }
        const { catalog: c, source: finalSource } = await fetchCatalog(src);
        if (!c.live.length && !c.movies.length && !c.series.length) throw new Error('Die Playlist ist leer.');
        applySource(finalSource);
        setRawCatalog(c);
        writeCachedCatalog(c);
        xmltvRef.current = null;
        epgCache.current.clear();
        infoCache.current.clear();
      } catch (e) {
        throw new Error(friendlyError(e));
      } finally {
        setLoadingLabel(null);
      }
    },
    [fetchCatalog, applySource]
  );

  const refresh = useCallback(async () => {
    if (!source) return;
    setError(null);
    try {
      const { catalog: c, source: next } = await fetchCatalog(source);
      if (next !== source) applySource(next);
      setRawCatalog(c);
      writeCachedCatalog(c);
      epgCache.current.clear();
      xmltvRef.current = null;
    } catch (e) {
      setError(friendlyError(e));
      throw new Error(friendlyError(e));
    } finally {
      setLoadingLabel(null);
    }
  }, [source, fetchCatalog, applySource]);

  const logout = useCallback(async () => {
    await storage.setSource(null);
    clearCachedCatalog();
    setSource(null);
    setRawCatalog(null);
    setAccount(null);
    xmltvRef.current = null;
    epgCache.current.clear();
    infoCache.current.clear();
  }, []);

  const toggleFavorite = useCallback((key: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      storage.setFavorites([...next]);
      return next;
    });
  }, []);

  const updateSettings = useCallback((s: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...s };
      storage.setSettings(next);
      return next;
    });
  }, []);

  const saveProgress = useCallback((e: Omit<HistoryEntry, 'updatedAt'>) => {
    setHistory((prev) => {
      const finished = e.duration > 0 && e.position / e.duration > 0.95;
      const rest = prev.filter((h) => h.key !== e.key);
      const next = finished && e.kind !== 'live' ? rest : [{ ...e, updatedAt: Date.now() }, ...rest].slice(0, 60);
      storage.setHistory(next);
      return next;
    });
  }, []);

  const removeHistory = useCallback((key: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.key !== key);
      storage.setHistory(next);
      return next;
    });
  }, []);

  const getMovieInfo = useCallback(
    async (m: Movie): Promise<MovieInfo> => {
      if (!source || source.type !== 'xtream') return {};
      const key = `movie:${m.id}`;
      if (infoCache.current.has(key)) return infoCache.current.get(key);
      const info = await xtream.getMovieInfo(source, m.id).catch((e) => {
        throw new Error(friendlyError(e));
      });
      infoCache.current.set(key, info);
      return info;
    },
    [source]
  );

  const getSeriesInfo = useCallback(
    async (s: Series): Promise<SeriesInfo> => {
      if (s.episodes) {
        return {
          plot: s.plot,
          seasons: [...new Set(s.episodes.map((e) => e.season))].sort((a, b) => a - b),
          episodes: s.episodes,
        };
      }
      if (!source || source.type !== 'xtream') return { seasons: [], episodes: [] };
      const key = `series:${s.id}`;
      if (infoCache.current.has(key)) return infoCache.current.get(key);
      // If this title has duplicates on other categories, try them when the main one fails.
      const candidates = [s, ...(s.alternates ?? [])];
      let lastErr: unknown;
      for (const c of candidates) {
        try {
          const info = await xtream.getSeriesInfo(source, c.id);
          if (info.episodes.length || c === candidates[candidates.length - 1]) {
            infoCache.current.set(key, info);
            return info;
          }
        } catch (e) {
          lastErr = e;
        }
      }
      throw new Error(friendlyError(lastErr));
    },
    [source]
  );

  const getEpg = useCallback(
    async (ch: LiveChannel): Promise<EpgEntry[]> => {
      if (!source) return [];
      const cached = epgCache.current.get(ch.id);
      if (cached && Date.now() - cached.at < 10 * 60_000) return cached.list;
      let list: EpgEntry[] = [];
      if (source.type === 'xtream') {
        list = await epgLimiter(() => xtream.getShortEpg(source, ch.id)).catch(() => []);
      } else if (source.epgUrl && ch.epgId) {
        if (!xmltvRef.current || Date.now() - xmltvRef.current.at > 6 * 3600_000) {
          const text = await fetchText(source.epgUrl, { timeoutMs: 120000, retries: 1 }).catch(() => '');
          xmltvRef.current = { data: parseXmltv(text), at: Date.now() };
        }
        list = xmltvRef.current.data.get(ch.epgId) ?? [];
      }
      epgCache.current.set(ch.id, { at: Date.now(), list });
      return list;
    },
    [source]
  );

  const liveFormat = useMemo<xtream.LiveFormat>(() => {
    if (settings.liveFormat !== 'auto') return settings.liveFormat;
    // AVPlayer (iOS / tvOS) can only play HLS for live streams.
    return Platform.OS === 'ios' ? 'm3u8' : 'ts';
  }, [settings.liveFormat]);

  const liveStream = useCallback(
    (ch: LiveChannel): StreamRequest => ({
      uri: ch.url ?? (source?.type === 'xtream' ? xtream.liveUrl(source, ch.id, liveFormat) : ''),
      isLive: true,
      title: ch.name,
      image: ch.logo,
      historyKey: `live:${ch.id}`,
    }),
    [source, liveFormat]
  );

  const movieStream = useCallback(
    (m: Movie): StreamRequest => ({
      uri: m.url ?? (source?.type === 'xtream' ? xtream.movieUrl(source, m.id, m.ext) : ''),
      isLive: false,
      title: m.name,
      subtitle: m.year ? String(m.year) : undefined,
      image: m.poster,
      historyKey: `movie:${m.id}`,
    }),
    [source]
  );

  const episodeStream = useCallback(
    (s: Series, ep: Episode): StreamRequest => ({
      uri: ep.url ?? (source?.type === 'xtream' ? xtream.episodeUrl(source, ep.id, ep.ext) : ''),
      isLive: false,
      title: s.name,
      subtitle: `S${ep.season} · F${ep.episode} – ${ep.title}`,
      image: ep.image ?? s.poster,
      historyKey: `episode:${ep.id}`,
    }),
    [source]
  );

  const value: Ctx = {
    booting,
    source,
    catalog,
    loadingLabel,
    error,
    account,
    settings,
    favorites,
    history,
    login,
    logout,
    refresh,
    toggleFavorite,
    updateSettings,
    saveProgress,
    removeHistory,
    getMovieInfo,
    getSeriesInfo,
    getEpg,
    liveStream,
    movieStream,
    episodeStream,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export { currentAndNext };
