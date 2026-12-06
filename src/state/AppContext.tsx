import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiMessage } from '../b44/api';
import { loadPlaylistCatalog, pruneCatalogFiles } from '../b44/catalogLoader';
import * as details from '../b44/details';
import { getDevice, type Device } from '../b44/device';
import { connectM3u, connectXtream, deletePlaylist, listPlaylists, refreshPlaylist, type Playlist } from '../b44/playlists';
import { prepareCatalog, type PreparedCatalog } from '../lib/catalog';
import { createLimiter } from '../lib/http';
import { storage, DEFAULT_SETTINGS, type Settings } from '../lib/storage';
import type { Catalog, EpgEntry, Episode, HistoryEntry, LiveChannel, Movie, MovieInfo, Series, SeriesInfo } from '../lib/types';
import { currentAndNext } from '../lib/xmltv';

const ADULT = /\b(adult|xxx|18\+|\+18|porn|erotic|erotik|for adults)\b/i;

function filterAdult(c: Catalog): Catalog {
  const bad = (kind: 'live' | 'movie' | 'series') => new Set(c.categories[kind].filter((x) => ADULT.test(x.rawName)).map((x) => x.id));
  const b = { live: bad('live'), movie: bad('movie'), series: bad('series') };
  return {
    ...c,
    categories: {
      live: c.categories.live.filter((x) => !b.live.has(x.id)),
      movie: c.categories.movie.filter((x) => !b.movie.has(x.id)),
      series: c.categories.series.filter((x) => !b.series.has(x.id)),
    },
    live: c.live.filter((x) => !b.live.has(x.categoryId)),
    movies: c.movies.filter((x) => !b.movie.has(x.categoryId)),
    series: c.series.filter((x) => !b.series.has(x.categoryId)),
  };
}

export type StreamRequest = {
  uri: string;
  altUri?: string;
  isLive: boolean;
  title: string;
  subtitle?: string;
  image?: string;
  historyKey?: string;
};

export type ConnectInput =
  | { kind: 'xtream'; name?: string; server: string; username: string; password: string }
  | { kind: 'm3u'; name?: string; url: string };

type Ctx = {
  booting: boolean;
  device: Device | null;
  playlists: Playlist[];
  playlist: Playlist | null;
  /** kept for older screens: truthy when a playlist is active */
  source: Playlist | null;
  catalog: PreparedCatalog | null;
  loadingLabel: string | null;
  error: string | null;
  settings: Settings;
  favorites: Set<string>;
  history: HistoryEntry[];
  connect: (input: ConnectInput) => Promise<void>;
  selectPlaylist: (id: string) => Promise<void>;
  removePlaylist: (id: string) => Promise<void>;
  checkForPlaylists: () => Promise<boolean>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  reloadCatalog: () => Promise<void>;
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
const ACTIVE_KEY = 'daskip.activePlaylist.v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [device, setDeviceState] = useState<Device | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [rawCatalog, setRawCatalog] = useState<Catalog | null>(null);
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const epgCache = useRef(new Map<string, { at: number; list: EpgEntry[] }>());
  const infoCache = useRef(new Map<string, any>());
  const loadToken = useRef(0);

  const playlist = useMemo(() => playlists.find((p) => p.id === activeId) ?? null, [playlists, activeId]);

  const catalog = useMemo(() => {
    if (!rawCatalog) return null;
    return prepareCatalog(settings.hideAdult ? filterAdult(rawCatalog) : rawCatalog);
  }, [rawCatalog, settings.hideAdult]);

  const loadCatalogFor = useCallback(async (p: Playlist) => {
    const token = ++loadToken.current;
    setError(null);
    setLoadingLabel('Katalog wird geladen …');
    try {
      const c = await loadPlaylistCatalog(p, (label) => token === loadToken.current && setLoadingLabel(label));
      if (token !== loadToken.current) return;
      setRawCatalog(c);
      epgCache.current.clear();
      infoCache.current.clear();
    } catch (e) {
      if (token === loadToken.current) setError(apiMessage(e));
    } finally {
      if (token === loadToken.current) setLoadingLabel(null);
    }
  }, []);

  const applyPlaylists = useCallback(async (list: Playlist[], preferId?: string | null) => {
    setPlaylists(list);
    const chosen = list.find((p) => p.id === preferId) ?? list[0] ?? null;
    setActiveId(chosen?.id ?? null);
    storage.setRaw(ACTIVE_KEY, chosen?.id ?? null);
    return chosen;
  }, []);

  // Boot: device identity, local data, playlists from the server, then the catalog.
  useEffect(() => {
    (async () => {
      if (process.env.EXPO_PUBLIC_MOCK === '1') {
        const { mockCatalog, mockPlaylist } = require('../b44/mock');
        setDeviceState({ mac: '0A:7F:3C:91:5E:D2', key: 'K7MR4QX9' });
        setPlaylists([mockPlaylist]);
        setActiveId('mock');
        setRawCatalog(mockCatalog());
        setBooting(false);
        return;
      }
      const [dev, favs, hist, st, savedActive] = await Promise.all([
        getDevice(),
        storage.getFavorites(),
        storage.getHistory(),
        storage.getSettings(),
        storage.getRaw(ACTIVE_KEY),
      ]);
      setDeviceState(dev);
      setFavorites(new Set(favs));
      setHistory(hist);
      setSettings(st);
      let list: Playlist[] = [];
      try {
        list = await listPlaylists(dev);
      } catch (e) {
        setError(apiMessage(e));
      }
      const chosen = await applyPlaylists(list, savedActive);
      setBooting(false);
      if (chosen) loadCatalogFor(chosen);
    })();
  }, [applyPlaylists, loadCatalogFor]);

  const checkForPlaylists = useCallback(async () => {
    try {
      const list = await listPlaylists();
      if (!list.length) return false;
      const chosen = await applyPlaylists(list, activeId);
      if (chosen && (!rawCatalog || chosen.id !== activeId)) loadCatalogFor(chosen);
      return true;
    } catch {
      return false;
    }
  }, [applyPlaylists, activeId, rawCatalog, loadCatalogFor]);

  const connect = useCallback(
    async (input: ConnectInput) => {
      setError(null);
      setLoadingLabel(input.kind === 'xtream' ? 'Zugang wird geprüft …' : 'Playlist wird importiert …');
      try {
        const result =
          input.kind === 'xtream'
            ? await connectXtream({ server: input.server.trim(), username: input.username.trim(), password: input.password, name: input.name })
            : await connectM3u({ url: input.url.trim(), name: input.name });
        if (!result?.playlist) throw new Error('Die Playlist konnte nicht verbunden werden.');
        const list = await listPlaylists().catch(() => [result.playlist]);
        const chosen = await applyPlaylists(list.length ? list : [result.playlist], result.playlist.id);
        setRawCatalog(null);
        if (chosen) loadCatalogFor(chosen);
      } catch (e) {
        setLoadingLabel(null);
        throw new Error(apiMessage(e));
      }
    },
    [applyPlaylists, loadCatalogFor]
  );

  const selectPlaylist = useCallback(
    async (id: string) => {
      const p = playlists.find((x) => x.id === id);
      if (!p) return;
      setActiveId(id);
      storage.setRaw(ACTIVE_KEY, id);
      setRawCatalog(null);
      await loadCatalogFor(p);
    },
    [playlists, loadCatalogFor]
  );

  const removePlaylist = useCallback(
    async (id: string) => {
      await deletePlaylist(id);
      const list = await listPlaylists().catch(() => playlists.filter((p) => p.id !== id));
      const chosen = await applyPlaylists(list, activeId === id ? null : activeId);
      if (!chosen) {
        setRawCatalog(null);
        pruneCatalogFiles([]);
      } else if (chosen.id !== activeId) {
        setRawCatalog(null);
        loadCatalogFor(chosen);
      }
    },
    [playlists, activeId, applyPlaylists, loadCatalogFor]
  );

  const logout = useCallback(async () => {
    if (playlist) await removePlaylist(playlist.id);
  }, [playlist, removePlaylist]);

  /** Asks the provider for a fresh catalog (server import), then reloads it. */
  const refresh = useCallback(async () => {
    if (!playlist) return;
    setError(null);
    setLoadingLabel('Playlist wird beim Anbieter aktualisiert …');
    try {
      await refreshPlaylist(playlist.id);
      const list = await listPlaylists();
      const chosen = await applyPlaylists(list, playlist.id);
      if (chosen) await loadCatalogFor(chosen);
    } catch (e) {
      setLoadingLabel(null);
      setError(apiMessage(e));
      throw new Error(apiMessage(e));
    }
  }, [playlist, applyPlaylists, loadCatalogFor]);

  const reloadCatalog = useCallback(async () => {
    const list = await listPlaylists().catch(() => playlists);
    const chosen = await applyPlaylists(list, activeId);
    if (chosen) await loadCatalogFor(chosen);
  }, [playlists, activeId, applyPlaylists, loadCatalogFor]);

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
      const finished = e.duration > 0 && e.position / e.duration >= 0.95;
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
      if (!playlist) return {};
      const key = `movie:${m.id}`;
      if (infoCache.current.has(key)) return infoCache.current.get(key);
      const info = await details.movieInfo(playlist, m.id);
      infoCache.current.set(key, info);
      return info;
    },
    [playlist]
  );

  const getSeriesInfo = useCallback(
    async (s: Series): Promise<SeriesInfo> => {
      if (s.episodes?.length) {
        return { plot: s.plot, seasons: [...new Set(s.episodes.map((e) => e.season))].sort((a, b) => a - b), episodes: s.episodes };
      }
      if (!playlist) return { seasons: [], episodes: [] };
      const key = `series:${s.id}`;
      if (infoCache.current.has(key)) return infoCache.current.get(key);
      const candidates = [s, ...(s.alternates ?? [])];
      let lastErr: unknown;
      for (const c of candidates) {
        try {
          const info = await details.seriesInfo(playlist, c.id);
          if (info.episodes.length || c === candidates[candidates.length - 1]) {
            infoCache.current.set(key, info);
            return info;
          }
        } catch (e) {
          lastErr = e;
        }
      }
      throw new Error(apiMessage(lastErr));
    },
    [playlist]
  );

  const getEpg = useCallback(
    async (ch: LiveChannel): Promise<EpgEntry[]> => {
      if (!playlist) return [];
      const cached = epgCache.current.get(ch.id);
      if (cached && Date.now() - cached.at < 5 * 60_000) return cached.list;
      const list = await epgLimiter(() => details.epg(playlist, ch.id)).catch(() => []);
      epgCache.current.set(ch.id, { at: Date.now(), list });
      return list;
    },
    [playlist]
  );

  const liveStream = useCallback(
    (ch: LiveChannel): StreamRequest => ({ uri: ch.url ?? '', isLive: true, title: ch.name, image: ch.logo, historyKey: `live:${ch.id}` }),
    []
  );

  const movieStream = useCallback(
    (m: Movie): StreamRequest => ({
      uri: m.url ?? '',
      isLive: false,
      title: m.name,
      subtitle: m.year ? String(m.year) : undefined,
      image: m.poster,
      historyKey: `movie:${m.id}`,
    }),
    []
  );

  const episodeStream = useCallback(
    (s: Series, ep: Episode): StreamRequest => ({
      uri: ep.url ?? '',
      altUri: ep.altUrl,
      isLive: false,
      title: s.name,
      subtitle: `S${ep.season} · F${ep.episode} – ${ep.title}`,
      image: ep.image ?? s.poster,
      historyKey: `episode:${ep.id}`,
    }),
    []
  );

  const value: Ctx = {
    booting,
    device,
    playlists,
    playlist,
    source: playlist,
    catalog,
    loadingLabel,
    error,
    settings,
    favorites,
    history,
    connect,
    selectPlaylist,
    removePlaylist,
    checkForPlaylists,
    logout,
    refresh,
    reloadCatalog,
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
