import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import type { Catalog, HistoryEntry, Source } from './types';

const K = {
  source: 'daskip.source.v1',
  favorites: 'daskip.favorites.v1',
  history: 'daskip.history.v1',
  settings: 'daskip.settings.v1',
};

export type Settings = {
  liveFormat: 'auto' | 'm3u8' | 'ts';
  autoRefreshHours: number;
  hideAdult: boolean;
  autoNext: boolean;
  introButton: boolean;
};

export const DEFAULT_SETTINGS: Settings = { liveFormat: 'auto', autoRefreshHours: 24, hideAdult: true, autoNext: true, introButton: true };

async function getJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
async function setJson(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export const storage = {
  getRaw: async (key: string) => {
    try {
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setRaw: (key: string, value: string | null) => (value ? AsyncStorage.setItem(key, value) : AsyncStorage.removeItem(key)).catch(() => {}),
  getSource: () => getJson<Source | null>(K.source, null),
  setSource: (s: Source | null) => (s ? setJson(K.source, s) : AsyncStorage.removeItem(K.source)),
  getFavorites: () => getJson<string[]>(K.favorites, []),
  setFavorites: (f: string[]) => setJson(K.favorites, f),
  getHistory: () => getJson<HistoryEntry[]>(K.history, []),
  setHistory: (h: HistoryEntry[]) => setJson(K.history, h),
  getSettings: async () => ({ ...DEFAULT_SETTINGS, ...(await getJson<Partial<Settings>>(K.settings, {})) }),
  setSettings: (s: Settings) => setJson(K.settings, s),
};

// The catalog can be several MB (40k+ entries), too large for AsyncStorage
// on Android, so it is cached as a file.
function catalogFile() {
  return new File(Paths.cache, 'daskip-catalog-v1.json');
}

export async function readCachedCatalog(): Promise<Catalog | null> {
  try {
    const f = catalogFile();
    if (!f.exists) return null;
    return JSON.parse(await f.text()) as Catalog;
  } catch {
    return null;
  }
}

export async function writeCachedCatalog(c: Catalog) {
  try {
    const f = catalogFile();
    if (!f.exists) f.create();
    await f.write(JSON.stringify(c));
  } catch {}
}

export function clearCachedCatalog() {
  try {
    const f = catalogFile();
    if (f.exists) f.delete();
  } catch {}
}
