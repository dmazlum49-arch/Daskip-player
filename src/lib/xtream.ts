import { cleanCategory, cleanTitle } from './clean';
import { fetchJson } from './http';
import type {
  AccountInfo,
  Catalog,
  Category,
  EpgEntry,
  Episode,
  Kind,
  LiveChannel,
  Movie,
  MovieInfo,
  Series,
  SeriesInfo,
  XtreamSource,
} from './types';

export function normalizeServer(input: string): string {
  let s = input.trim();
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  s = s.replace(/\/(player_api\.php|get\.php|xmltv\.php|panel_api\.php).*$/i, '');
  return s.replace(/\/+$/, '');
}

/** Recognises a pasted Xtream M3U link like http://host:port/get.php?username=x&password=y&type=m3u_plus */
export function xtreamFromUrl(url: string): Omit<XtreamSource, 'name' | 'type'> | null {
  const m = url.trim().match(/^(https?:\/\/[^/?#]+)(?:\/[^?#]*)?\?(.*)$/i);
  if (!m) return null;
  const params = new URLSearchParams(m[2]);
  const username = params.get('username');
  const password = params.get('password');
  if (!username || !password) return null;
  return { server: m[1], username, password };
}

function api(src: XtreamSource, action?: string, extra: Record<string, string | number> = {}) {
  const q = new URLSearchParams({ username: src.username, password: src.password });
  if (action) q.set('action', action);
  for (const [k, v] of Object.entries(extra)) q.set(k, String(v));
  return `${normalizeServer(src.server)}/player_api.php?${q.toString()}`;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const firstImage = (v: unknown): string | undefined => (Array.isArray(v) ? str(v[0]) : str(v));
const yearOf = (v: unknown): number | undefined => {
  const m = String(v ?? '').match(/(19|20)\d{2}/);
  return m ? Number(m[0]) : undefined;
};

export async function authenticate(src: XtreamSource): Promise<AccountInfo> {
  const res = await fetchJson<any>(api(src), { retries: 2, timeoutMs: 20000 });
  const u = res?.user_info;
  if (!u || Number(u.auth) !== 1) throw new Error('Anmeldung fehlgeschlagen. Bitte Zugangsdaten prüfen.');
  return {
    status: str(u.status),
    expires: num(u.exp_date) ? Number(u.exp_date) * 1000 : undefined,
    maxConnections: num(u.max_connections),
    activeConnections: Number(u.active_cons) || 0,
  };
}

function mapCategories(list: any[], kind: Kind, counts: Map<string, number>): Category[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((c) => {
      const raw = String(c.category_name ?? '');
      const cleaned = cleanCategory(raw);
      const id = String(c.category_id);
      return {
        id,
        rawName: raw,
        name: cleaned.country ? `${cleaned.name}` : cleaned.name,
        kind,
        count: counts.get(id) ?? 0,
      };
    })
    .filter((c) => c.count > 0);
}

function countBy<T extends { categoryId: string }>(items: T[]) {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.categoryId, (m.get(i.categoryId) ?? 0) + 1);
  return m;
}

export async function loadCatalog(src: XtreamSource, onProgress?: (label: string) => void): Promise<Catalog> {
  onProgress?.('Sender werden geladen …');
  const [liveCats, liveRaw] = await Promise.all([
    fetchJson<any[]>(api(src, 'get_live_categories')),
    fetchJson<any[]>(api(src, 'get_live_streams'), { timeoutMs: 90000 }),
  ]);
  onProgress?.('Filme werden geladen …');
  const [vodCats, vodRaw] = await Promise.all([
    fetchJson<any[]>(api(src, 'get_vod_categories')),
    fetchJson<any[]>(api(src, 'get_vod_streams'), { timeoutMs: 90000 }),
  ]);
  onProgress?.('Serien werden geladen …');
  const [serCats, serRaw] = await Promise.all([
    fetchJson<any[]>(api(src, 'get_series_categories')),
    fetchJson<any[]>(api(src, 'get_series'), { timeoutMs: 90000 }),
  ]);
  onProgress?.('Wird aufbereitet …');

  const live: LiveChannel[] = (Array.isArray(liveRaw) ? liveRaw : []).map((s) => {
    const c = cleanTitle(String(s.name ?? ''), { kind: 'live' });
    return {
      kind: 'live',
      id: String(s.stream_id),
      name: c.name,
      rawName: String(s.name ?? ''),
      logo: str(s.stream_icon),
      categoryId: String(s.category_id ?? ''),
      epgId: str(s.epg_channel_id),
      quality: c.quality,
      num: num(s.num),
    };
  });

  const moviesAll: Movie[] = (Array.isArray(vodRaw) ? vodRaw : []).map((s) => {
    const c = cleanTitle(String(s.name ?? ''), { kind: 'movie' });
    return {
      kind: 'movie',
      id: String(s.stream_id),
      name: c.name,
      rawName: String(s.name ?? ''),
      year: c.year ?? yearOf(s.year ?? s.releaseDate),
      poster: str(s.stream_icon),
      rating: num(s.rating),
      categoryId: String(s.category_id ?? ''),
      ext: str(s.container_extension) ?? 'mp4',
      added: num(s.added),
      tmdb: str(String(s.tmdb ?? s.tmdb_id ?? '')) ?? undefined,
    };
  });

  const seriesAll: Series[] = (Array.isArray(serRaw) ? serRaw : []).map((s) => {
    const c = cleanTitle(String(s.name ?? ''), { kind: 'series' });
    return {
      kind: 'series',
      id: String(s.series_id),
      name: c.name,
      rawName: String(s.name ?? ''),
      year: c.year ?? yearOf(s.releaseDate ?? s.release_date ?? s.year),
      poster: str(s.cover),
      backdrop: firstImage(s.backdrop_path),
      rating: num(s.rating),
      plot: str(s.plot),
      categoryId: String(s.category_id ?? ''),
      added: num(s.last_modified),
      tmdb: str(String(s.tmdb ?? s.tmdb_id ?? '')) ?? undefined,
    };
  });

  // Category counts are computed before merging duplicates so every category keeps its items.
  const categories = {
    live: mapCategories(liveCats, 'live', countBy(live)),
    movie: mapCategories(vodCats, 'movie', countBy(moviesAll)),
    series: mapCategories(serCats, 'series', countBy(seriesAll)),
  };

  return {
    loadedAt: Date.now(),
    categories,
    live,
    movies: moviesAll,
    series: seriesAll,
  };
}

export async function getMovieInfo(src: XtreamSource, id: string): Promise<MovieInfo> {
  const res = await fetchJson<any>(api(src, 'get_vod_info', { vod_id: id }));
  const i = res?.info ?? {};
  return {
    plot: str(i.plot ?? i.description),
    genre: str(i.genre),
    cast: str(i.cast ?? i.actors),
    director: str(i.director),
    duration: str(i.duration),
    backdrop: firstImage(i.backdrop_path) ?? str(i.cover_big) ?? str(i.movie_image),
    rating: num(i.rating),
    year: yearOf(i.releasedate ?? i.release_date),
    trailer: str(i.youtube_trailer),
  };
}

export async function getSeriesInfo(src: XtreamSource, id: string): Promise<SeriesInfo> {
  const res = await fetchJson<any>(api(src, 'get_series_info', { series_id: id }), { retries: 4 });
  const i = res?.info ?? {};
  const rawEps = res?.episodes ?? {};
  const lists: any[][] = Array.isArray(rawEps) ? (Array.isArray(rawEps[0]) ? rawEps : [rawEps]) : Object.values(rawEps);
  const episodes: Episode[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      episodes.push({
        id: String(e.id),
        title: str(e.title) ?? `Folge ${e.episode_num}`,
        season: Number(e.season) || 1,
        episode: Number(e.episode_num) || 0,
        ext: str(e.container_extension) ?? 'mp4',
        plot: str(e.info?.plot),
        image: str(e.info?.movie_image),
        duration: str(e.info?.duration),
      });
    }
  }
  episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);
  const seasons = [...new Set(episodes.map((e) => e.season))].sort((a, b) => a - b);
  return {
    plot: str(i.plot),
    genre: str(i.genre),
    cast: str(i.cast),
    backdrop: firstImage(i.backdrop_path),
    rating: num(i.rating),
    year: yearOf(i.releaseDate ?? i.release_date),
    seasons,
    episodes,
  };
}

function b64(s: unknown): string {
  const v = String(s ?? '');
  try {
    if (typeof atob === 'function') {
      const bin = atob(v);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
  } catch {}
  return v;
}

export async function getShortEpg(src: XtreamSource, streamId: string, limit = 4): Promise<EpgEntry[]> {
  const res = await fetchJson<any>(api(src, 'get_short_epg', { stream_id: streamId, limit }), { retries: 1, timeoutMs: 15000 });
  const list: any[] = res?.epg_listings ?? [];
  return list
    .map((e) => ({
      title: b64(e.title),
      description: b64(e.description) || undefined,
      start: Number(e.start_timestamp) * 1000 || Date.parse(e.start),
      end: Number(e.stop_timestamp) * 1000 || Date.parse(e.end ?? e.stop),
    }))
    .filter((e) => e.title && Number.isFinite(e.start) && Number.isFinite(e.end));
}

export type LiveFormat = 'm3u8' | 'ts';

export function liveUrl(src: XtreamSource, id: string, format: LiveFormat) {
  return `${normalizeServer(src.server)}/live/${encodeURIComponent(src.username)}/${encodeURIComponent(src.password)}/${id}.${format}`;
}
export function movieUrl(src: XtreamSource, id: string, ext = 'mp4') {
  return `${normalizeServer(src.server)}/movie/${encodeURIComponent(src.username)}/${encodeURIComponent(src.password)}/${id}.${ext}`;
}
export function episodeUrl(src: XtreamSource, id: string, ext = 'mp4') {
  return `${normalizeServer(src.server)}/series/${encodeURIComponent(src.username)}/${encodeURIComponent(src.password)}/${id}.${ext}`;
}
export function xmltvUrl(src: XtreamSource) {
  return `${normalizeServer(src.server)}/xmltv.php?username=${encodeURIComponent(src.username)}&password=${encodeURIComponent(src.password)}`;
}

