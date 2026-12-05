import { cleanCategory, cleanTitle } from './clean';
import type { Catalog, Category, Episode, Kind, LiveChannel, Movie, Series } from './types';

type Entry = {
  name: string;
  url: string;
  attrs: Record<string, string>;
};

export function parseM3UEntries(text: string): { entries: Entry[]; epgUrl?: string } {
  const lines = text.split(/\r?\n/);
  const entries: Entry[] = [];
  let epgUrl: string | undefined;
  let pending: { name: string; attrs: Record<string, string> } | null = null;
  let groupFromExtgrp: string | undefined;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTM3U')) {
      const m = line.match(/(?:x-tvg-url|url-tvg)="([^"]+)"/i);
      if (m) epgUrl = m[1].split(',')[0].trim();
      continue;
    }
    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      const re = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
      let m: RegExpExecArray | null;
      const header = line.slice(0, findNameComma(line));
      while ((m = re.exec(header))) attrs[m[1].toLowerCase()] = m[2];
      const name = line.slice(findNameComma(line) + 1).trim();
      pending = { name: name || attrs['tvg-name'] || 'Unbenannt', attrs };
      continue;
    }
    if (line.startsWith('#EXTGRP:')) {
      groupFromExtgrp = line.slice(8).trim();
      continue;
    }
    if (line.startsWith('#')) continue;
    if (pending) {
      if (!pending.attrs['group-title'] && groupFromExtgrp) pending.attrs['group-title'] = groupFromExtgrp;
      entries.push({ name: pending.name, url: line, attrs: pending.attrs });
      pending = null;
      groupFromExtgrp = undefined;
    }
  }
  return { entries, epgUrl };
}

// The name starts after the first comma that is not inside quotes.
function findNameComma(line: string): number {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ',' && !inQuotes) return i;
  }
  return line.length;
}

const VOD_EXT = /\.(mp4|mkv|avi|mov|m4v|wmv|flv|webm)(\?.*)?$/i;
const EPISODE_RE = /^(.*?)[\s._\-–:|]*\bS(\d{1,2})\s*[._\-]?\s*E(\d{1,3})\b(.*)$/i;
const EPISODE_RE2 = /^(.*?)[\s._\-–:|]+(\d{1,2})x(\d{1,3})\b(.*)$/i;

export function classify(e: Entry): Kind {
  const url = e.url.toLowerCase();
  if (/\/series\//.test(url)) return 'series';
  if (/\/movie\//.test(url)) return 'movie';
  if (EPISODE_RE.test(e.name) && VOD_EXT.test(url)) return 'series';
  if (VOD_EXT.test(url)) return 'movie';
  const group = (e.attrs['group-title'] ?? '').toLowerCase();
  if (/\b(series|serien|dizi)\b/.test(group) && EPISODE_RE.test(e.name)) return 'series';
  return 'live';
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function buildCatalogFromM3U(text: string): { catalog: Catalog; epgUrl?: string } {
  const { entries, epgUrl } = parseM3UEntries(text);
  const catIds = new Map<string, string>(); // key kind|group -> id
  const catList: Record<Kind, Category[]> = { live: [], movie: [], series: [] };
  const catById = new Map<string, Category>();

  const catFor = (kind: Kind, group: string): string => {
    const g = group || 'Ohne Kategorie';
    const key = `${kind}|${g}`;
    let id = catIds.get(key);
    if (!id) {
      id = `${kind[0]}${catIds.size + 1}`;
      catIds.set(key, id);
      const created: Category = { id, rawName: g, name: cleanCategory(g).name, kind, count: 0 };
      catList[kind].push(created);
      catById.set(id, created);
    }
    catById.get(id)!.count++;
    return id;
  };

  const live: LiveChannel[] = [];
  const movies: Movie[] = [];
  const seriesMap = new Map<string, Series>();

  for (const e of entries) {
    const kind = classify(e);
    const group = e.attrs['group-title'] ?? '';
    const logo = e.attrs['tvg-logo'] || undefined;
    if (kind === 'live') {
      const c = cleanTitle(e.name, { kind: 'live' });
      live.push({
        kind: 'live',
        id: hash(e.url),
        name: c.name,
        rawName: e.name,
        logo,
        categoryId: catFor('live', group),
        epgId: e.attrs['tvg-id'] || undefined,
        quality: c.quality,
        num: live.length + 1,
        url: e.url,
      });
    } else if (kind === 'movie') {
      const c = cleanTitle(e.name, { kind: 'movie' });
      const ext = e.url.match(VOD_EXT)?.[1]?.toLowerCase();
      movies.push({
        kind: 'movie',
        id: hash(e.url),
        name: c.name,
        rawName: e.name,
        year: c.year,
        poster: logo,
        categoryId: catFor('movie', group),
        ext,
        added: entries.length - movies.length, // keep playlist order as "newest first"
        url: e.url,
      });
    } else {
      const m = e.name.match(EPISODE_RE) ?? e.name.match(EPISODE_RE2);
      const showRaw = m ? m[1] : e.name;
      const c = cleanTitle(showRaw, { kind: 'series' });
      const key = `${group}|${c.name.toLowerCase()}`;
      let s = seriesMap.get(key);
      if (!s) {
        s = {
          kind: 'series',
          id: hash(key),
          name: c.name,
          rawName: showRaw.trim(),
          year: c.year,
          poster: logo,
          categoryId: catFor('series', group),
          added: entries.length - seriesMap.size,
          episodes: [],
        };
        seriesMap.set(key, s);
      }
      const season = m ? Number(m[2]) : 1;
      const episode = m ? Number(m[3]) : s.episodes!.length + 1;
      const rest = m ? m[4].replace(/^[\s\-–:|.]+/, '').trim() : '';
      const ep: Episode = {
        id: hash(e.url),
        title: rest || `Folge ${episode}`,
        season,
        episode,
        image: logo,
        url: e.url,
      };
      s.episodes!.push(ep);
    }
  }

  const series = [...seriesMap.values()];
  // series categories counted per show, not per episode
  for (const c of catList.series) c.count = 0;
  for (const s of series) {
    s.episodes!.sort((a, b) => a.season - b.season || a.episode - b.episode);
    const cat = catById.get(s.categoryId);
    if (cat) cat.count++;
  }

  return {
    catalog: {
      loadedAt: Date.now(),
      categories: catList,
      live,
      movies,
      series,
    },
    epgUrl,
  };
}
