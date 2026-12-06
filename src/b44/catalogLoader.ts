// Downloads the playlist's catalog file(s) from the DASKIP backend and turns them into the
// app's catalog model, streaming (download -> gzip -> JSON element by element).
import { File, Paths } from 'expo-file-system';
import { DecodeUTF8, Gunzip } from 'fflate';
import { cleanCategory, cleanTitle } from '../lib/clean';
import type { Catalog, Category, Episode, Kind, LiveChannel, Movie, Series } from '../lib/types';
import { signFile } from './api';
import { CatalogSplitter, type ArrayName } from './jsonStream';
import { catalogSignedUrl, type Playlist } from './playlists';
import { displayTitle, spotlightScore } from './titles';

const CHUNK = 256 * 1024;

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function cacheFileFor(uri: string) {
  return new File(Paths.cache, `daskip-cat-${hash(uri)}.bin`);
}

/** Removes cached catalog files that no longer belong to the given URIs. */
export function pruneCatalogFiles(keep: string[]) {
  try {
    const keepNames = new Set(keep.map((u) => `daskip-cat-${hash(u)}.bin`));
    for (const entry of Paths.cache.list()) {
      if (entry instanceof File && entry.name.startsWith('daskip-cat-') && !keepNames.has(entry.name)) entry.delete();
    }
  } catch {}
}

async function ensureFile(uri: string, sign: () => Promise<string>, onProgress?: (label: string) => void): Promise<File> {
  const file = cacheFileFor(uri);
  if (file.exists && file.size > 0) return file;
  onProgress?.('Katalog wird heruntergeladen …');
  const url = await sign();
  const tmp = new File(Paths.cache, `${file.name}.part`);
  try {
    if (tmp.exists) tmp.delete();
  } catch {}
  const downloaded = await File.downloadFileAsync(url, tmp, { idempotent: true });
  if (file.exists) file.delete();
  downloaded.move(file);
  return file;
}

async function streamFile(file: File, splitter: CatalogSplitter, onProgress?: (pct: number) => void, stopAfter?: () => boolean) {
  const handle = file.open();
  const total = file.size || 1;
  let read = 0;
  try {
    const first = await handle.readBytes(CHUNK);
    read += first.length;
    const gzip = first.length > 2 && first[0] === 0x1f && first[1] === 0x8b;
    const decoder = new DecodeUTF8((text) => splitter.push(text));
    const gunzip = gzip ? new Gunzip((data, final) => decoder.push(data, final)) : null;
    const feed = (bytes: Uint8Array, final: boolean) => (gunzip ? gunzip.push(bytes, final) : decoder.push(bytes, final));
    let chunk = first;
    let lastTick = 0;
    while (true) {
      const next = chunk.length === CHUNK ? await handle.readBytes(CHUNK) : new Uint8Array(0);
      read += next.length;
      const final = next.length === 0;
      feed(chunk, final);
      if (final) break;
      chunk = next;
      const pct = Math.min(99, Math.round((read / total) * 100));
      if (pct !== lastTick) {
        lastTick = pct;
        onProgress?.(pct);
        // yield to the UI thread now and then
        await new Promise((r) => setTimeout(r, 0));
      }
      if (stopAfter?.()) break;
    }
  } finally {
    handle.close();
  }
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const added = (v: unknown) => {
  const t = Date.parse(String(v ?? ''));
  return Number.isFinite(t) && t > 0 ? Math.floor(t / 1000) : undefined;
};

type Builder = {
  live: LiveChannel[];
  movies: Movie[];
  series: Series[];
  cats: Record<Kind, Map<string, number>>;
};

function addCat(b: Builder, kind: Kind, name: string) {
  b.cats[kind].set(name, (b.cats[kind].get(name) ?? 0) + 1);
}

function mapEpisode(e: any, seriesId: string): Episode {
  return {
    id: String(e.id),
    title: str(e.title) ?? `Folge ${e.number}`,
    season: Number(e.season) || 1,
    episode: Number(e.number) || 0,
    plot: str(e.description),
    image: str(e.still),
    duration: str(e.duration),
    url: str(e.streamUrl),
    altUrl: str(e.altStreamUrl),
    container: str(e.container),
  } as Episode;
}

function onItem(b: Builder, array: ArrayName, it: any) {
  if (array === 'channels') {
    const raw = String(it.name ?? '');
    const c = cleanTitle(raw, { kind: 'live' });
    const category = str(it.category) ?? 'Sonstige';
    addCat(b, 'live', category);
    b.live.push({
      kind: 'live',
      id: String(it.id),
      name: c.name,
      rawName: raw,
      logo: str(it.logo),
      categoryId: category,
      epgId: str(it.epgChannelId),
      quality: c.quality,
      num: num(it.number) ?? b.live.length + 1,
      url: str(it.streamUrl),
    });
  } else if (array === 'movies') {
    const t = displayTitle(it.title, it.year);
    const category = str(Array.isArray(it.genres) ? it.genres[0] : undefined) ?? 'Filme';
    addCat(b, 'movie', category);
    b.movies.push({
      kind: 'movie',
      id: String(it.id),
      name: t.title,
      rawName: String(it.title ?? ''),
      year: t.year ?? undefined,
      poster: str(it.poster) ?? str(it.thumb),
      backdrop: str(it.backdrop),
      rating: num(it.popularity),
      categoryId: category,
      added: added(it.added),
      url: str(it.streamUrl),
      ext: str(it.streamUrl)?.split('?')[0].split('.').pop()?.toLowerCase(),
      score: spotlightScore(it),
    } as Movie);
  } else {
    const t = displayTitle(it.title, it.year);
    const category = str(Array.isArray(it.genres) ? it.genres[0] : undefined) ?? 'Serien';
    addCat(b, 'series', category);
    const id = String(it.id);
    const episodes: Episode[] = [];
    if (Array.isArray(it.seasons)) for (const s of it.seasons) for (const e of s?.episodes ?? []) episodes.push(mapEpisode(e, id));
    b.series.push({
      kind: 'series',
      id,
      name: t.title,
      rawName: String(it.title ?? ''),
      year: t.year ?? undefined,
      poster: str(it.poster) ?? str(it.thumb),
      backdrop: str(it.backdrop),
      rating: num(it.popularity),
      plot: str(it.description)?.slice(0, 1500),
      categoryId: category,
      added: added(it.added),
      episodes: episodes.length ? episodes : undefined,
      score: spotlightScore(it),
    } as Series);
  }
}

function categories(kind: Kind, m: Map<string, number>): Category[] {
  return [...m.entries()].map(([id, count]) => ({ id, rawName: id, name: cleanCategory(id).name || id, kind, count }));
}

export async function loadPlaylistCatalog(playlist: Playlist, onProgress?: (label: string) => void): Promise<Catalog> {
  if (!playlist.catalog_uri) throw new Error('Für diese Playlist ist noch kein Katalog gespeichert. Bitte in den Einstellungen aktualisieren.');
  const b: Builder = { live: [], movies: [], series: [], cats: { live: new Map(), movie: new Map(), series: new Map() } };

  const main = await ensureFile(playlist.catalog_uri, () => catalogSignedUrl(playlist.id), onProgress);
  onProgress?.('Katalog wird aufbereitet …');
  await streamFile(main, new CatalogSplitter((a, it) => onItem(b, a, it)), (p) => onProgress?.(`Katalog wird aufbereitet … ${p} %`));

  if (playlist.movies_uri) {
    try {
      const moviesFile = await ensureFile(playlist.movies_uri, () => signFile(playlist.movies_uri!), onProgress);
      b.movies = [];
      b.cats.movie.clear();
      await streamFile(moviesFile, new CatalogSplitter((a, it) => a === 'movies' && onItem(b, a, it)), (p) =>
        onProgress?.(`Filme werden aufbereitet … ${p} %`)
      );
    } catch {
      // Live-TV and series stay usable even if the separate movie list fails.
    }
  }
  pruneCatalogFiles([playlist.catalog_uri, playlist.movies_uri ?? ''].filter(Boolean));

  return {
    loadedAt: Date.now(),
    categories: { live: categories('live', b.cats.live), movie: categories('movie', b.cats.movie), series: categories('series', b.cats.series) },
    live: b.live,
    movies: b.movies,
    series: b.series,
  };
}
