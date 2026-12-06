import { dedupe, dedupeKey } from './clean';
import type { Catalog, Category, Kind, LiveChannel, Movie, Series } from './types';

export type PreparedCatalog = {
  raw: Catalog;
  live: LiveChannel[];
  movies: Movie[]; // deduplicated, newest first
  series: Series[]; // deduplicated, newest first
  moviesByScore: Movie[]; // deduplicated, most popular first (web "Beliebt")
  seriesByScore: Series[];
  categories: Record<Kind, Category[]>;
  byCategory: Map<string, (LiveChannel | Movie | Series)[]>;
  liveById: Map<string, LiveChannel>;
  movieById: Map<string, Movie>;
  seriesById: Map<string, Series>;
  searchIndex: { key: string; item: LiveChannel | Movie | Series }[];
};

const byAddedDesc = (a: { added?: number }, b: { added?: number }) => (b.added ?? 0) - (a.added ?? 0);

function catKey(kind: Kind, id: string) {
  return `${kind}:${id}`;
}

export function categoryKey(kind: Kind, id: string) {
  return catKey(kind, id);
}

export function prepareCatalog(raw: Catalog): PreparedCatalog {
  const liveById = new Map(raw.live.map((c) => [c.id, c]));
  const movieById = new Map(raw.movies.map((m) => [m.id, m]));
  const seriesById = new Map(raw.series.map((s) => [s.id, s]));

  const byCategory = new Map<string, (LiveChannel | Movie | Series)[]>();
  const push = (key: string, item: LiveChannel | Movie | Series) => {
    const list = byCategory.get(key);
    if (list) list.push(item);
    else byCategory.set(key, [item]);
  };
  for (const c of raw.live) push(catKey('live', c.categoryId), c);

  const movieGroups = new Map<string, Movie[]>();
  for (const m of raw.movies) {
    const k = catKey('movie', m.categoryId);
    (movieGroups.get(k) ?? movieGroups.set(k, []).get(k)!).push(m);
  }
  for (const [k, list] of movieGroups) byCategory.set(k, dedupe(list).sort(byAddedDesc));

  const seriesGroups = new Map<string, Series[]>();
  for (const s of raw.series) {
    const k = catKey('series', s.categoryId);
    (seriesGroups.get(k) ?? seriesGroups.set(k, []).get(k)!).push(s);
  }
  for (const [k, list] of seriesGroups) byCategory.set(k, dedupe(list).sort(byAddedDesc));

  const movies = dedupe(raw.movies).sort(byAddedDesc);
  const series = dedupe(raw.series).sort(byAddedDesc);

  const categories: Record<Kind, Category[]> = {
    live: raw.categories.live.map((c) => ({ ...c, count: byCategory.get(catKey('live', c.id))?.length ?? 0 })).filter((c) => c.count > 0),
    movie: raw.categories.movie.map((c) => ({ ...c, count: byCategory.get(catKey('movie', c.id))?.length ?? 0 })).filter((c) => c.count > 0),
    series: raw.categories.series.map((c) => ({ ...c, count: byCategory.get(catKey('series', c.id))?.length ?? 0 })).filter((c) => c.count > 0),
  };

  const searchIndex = [
    ...raw.live.map((item) => ({ key: dedupeKey(item.name), item })),
    ...movies.map((item) => ({ key: dedupeKey(item.name), item })),
    ...series.map((item) => ({ key: dedupeKey(item.name), item })),
  ];

  const byScore = <T extends { score?: number }>(l: T[]) => [...l].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return { raw, live: raw.live, movies, series, moviesByScore: byScore(movies), seriesByScore: byScore(series), categories, byCategory, liveById, movieById, seriesById, searchIndex };
}

export function search(cat: PreparedCatalog, query: string, limit = 60) {
  const q = dedupeKey(query);
  if (q.length < 2) return { live: [] as LiveChannel[], movies: [] as Movie[], series: [] as Series[] };
  const live: LiveChannel[] = [];
  const movies: Movie[] = [];
  const series: Series[] = [];
  const starts: typeof cat.searchIndex = [];
  const contains: typeof cat.searchIndex = [];
  for (const e of cat.searchIndex) {
    if (e.key.startsWith(q)) starts.push(e);
    else if (e.key.includes(q)) contains.push(e);
  }
  for (const { item } of [...starts, ...contains]) {
    if (item.kind === 'live' && live.length < limit) live.push(item);
    else if (item.kind === 'movie' && movies.length < limit) movies.push(item);
    else if (item.kind === 'series' && series.length < limit) series.push(item);
  }
  return { live, movies, series };
}

export function similar<T extends Movie | Series>(cat: PreparedCatalog, item: T, limit = 15): T[] {
  const list = (cat.byCategory.get(catKey(item.kind, item.categoryId)) ?? []) as T[];
  return list.filter((x) => x.id !== item.id).slice(0, limit);
}
