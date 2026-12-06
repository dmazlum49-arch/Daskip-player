// Detail data (movie info, series episodes, EPG). Xtream playlists are asked directly from the
// device first (like the web app's iOS bridge): many providers block data-center IPs, which
// is what made the server path fail with HTTP 520. The backend function is the fallback.
import type { EpgEntry, Episode, MovieInfo, SeriesInfo, XtreamSource } from '../lib/types';
import * as xtream from '../lib/xtream';
import { invoke } from './api';
import { playlistCredentials, type Playlist } from './playlists';

const strip = (id: string, prefix: RegExp) => String(id).replace(prefix, '');

async function directSource(playlist: Playlist): Promise<XtreamSource | null> {
  if (playlist.kind !== 'xtream') return null;
  try {
    const c = await playlistCredentials(playlist.id);
    if (c.kind !== 'xtream') return null;
    return { type: 'xtream', name: playlist.name, server: c.server, username: c.username, password: c.password };
  } catch {
    return null;
  }
}

const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v.trim() ? v.split(/\s*,\s*/) : [];

export async function movieInfo(playlist: Playlist, movieId: string): Promise<MovieInfo> {
  if (playlist.kind !== 'xtream') return {};
  try {
    const data = await invoke<{ info: any }>('iptvVodInfo', { playlistId: playlist.id, movieId });
    const i = data?.info;
    if (i) {
      const genres = list(i.genres);
      return {
        plot: i.plot || undefined,
        genre: genres.join(', ') || undefined,
        castList: Array.isArray(i.cast) ? i.cast.filter((c: any) => c?.name) : undefined,
        cast: Array.isArray(i.cast) ? i.cast.map((c: any) => c.name).join(', ') : undefined,
        crew: Array.isArray(i.crew) ? i.crew : undefined,
        director: Array.isArray(i.crew) ? i.crew.find((c: any) => /regie|director/i.test(c.role))?.names?.join(', ') : undefined,
        backdrop: i.backdrop || undefined,
        rating: Number(i.rating) || undefined,
        year: Number(String(i.released ?? '').slice(0, 4)) || undefined,
        duration: i.runtime ? `${i.runtime} Min.` : undefined,
        trailer: i.trailer || undefined,
        age: i.age || undefined,
        originalTitle: i.originalTitle || undefined,
        country: list(i.country).join(', ') || undefined,
      };
    }
  } catch {}
  const src = await directSource(playlist);
  if (!src) return {};
  return xtream.getMovieInfo(src, strip(movieId, /^xt-vod-/)).catch(() => ({}));
}

export async function seriesInfo(playlist: Playlist, seriesId: string): Promise<SeriesInfo> {
  const cleanId = strip(seriesId, /^xt-series-/);
  const src = await directSource(playlist);
  if (src) {
    try {
      const info = await xtream.getSeriesInfo(src, cleanId);
      if (info.episodes.length) {
        return { ...info, episodes: info.episodes.map((e) => ({ ...e, url: xtream.episodeUrl(src, e.id, e.ext) })) };
      }
    } catch {}
  }
  const data = await invoke<{ seasons: any[]; info?: any }>('iptvSeriesInfo', { playlistId: playlist.id, seriesId: cleanId }, { timeoutMs: 90000 });
  const episodes: Episode[] = [];
  for (const s of data?.seasons ?? []) {
    for (const e of s?.episodes ?? []) {
      episodes.push({
        id: String(e.id),
        title: e.title || `Folge ${e.number}`,
        season: Number(e.season ?? s.number) || 1,
        episode: Number(e.number) || 0,
        plot: e.description || undefined,
        image: e.still || undefined,
        duration: e.duration || undefined,
        url: e.streamUrl || undefined,
        altUrl: e.altStreamUrl || undefined,
        container: e.container || undefined,
      });
    }
  }
  episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);
  const i = data?.info ?? {};
  return {
    plot: i.plot || undefined,
    genre: list(i.genres).join(', ') || undefined,
    cast: Array.isArray(i.cast) ? i.cast.map((c: any) => c.name).join(', ') : undefined,
    backdrop: i.backdrop || undefined,
    rating: Number(i.rating) || undefined,
    year: Number(String(i.released ?? '').slice(0, 4)) || undefined,
    seasons: [...new Set(episodes.map((e) => e.season))].sort((a, b) => a - b),
    episodes,
  };
}

export async function epg(playlist: Playlist, channelId: string): Promise<EpgEntry[]> {
  if (playlist.kind !== 'xtream') return [];
  const streamId = strip(channelId, /^xt-live-/);
  const src = await directSource(playlist);
  if (src) {
    try {
      const l = await xtream.getShortEpg(src, streamId, 6);
      if (l.length) return l;
    } catch {}
  }
  try {
    const data = await invoke<{ programs: any[] }>('iptvEpg', { playlistId: playlist.id, streamId }, { timeoutMs: 20000 });
    return (data?.programs ?? [])
      .map((p) => ({ title: p.title, description: p.description || undefined, start: Date.parse(p.start), end: Date.parse(p.end) }))
      .filter((e) => e.title && Number.isFinite(e.start) && Number.isFinite(e.end));
  } catch {
    return [];
  }
}
