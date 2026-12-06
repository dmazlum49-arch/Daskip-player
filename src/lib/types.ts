export type XtreamSource = {
  type: 'xtream';
  name: string;
  server: string; // e.g. http://example.com:8080
  username: string;
  password: string;
};

export type M3USource = {
  type: 'm3u';
  name: string;
  url: string;
  epgUrl?: string;
};

export type Source = XtreamSource | M3USource;

export type Kind = 'live' | 'movie' | 'series';

export type Category = {
  id: string;
  name: string; // cleaned display name
  rawName: string;
  kind: Kind;
  count: number;
};

export type Quality = 'SD' | 'HD' | 'FHD' | '4K' | undefined;

export type LiveChannel = {
  kind: 'live';
  id: string;
  name: string;
  rawName: string;
  logo?: string;
  categoryId: string;
  epgId?: string;
  quality: Quality;
  num?: number;
  url?: string; // only for M3U sources
};

export type Movie = {
  kind: 'movie';
  id: string;
  name: string;
  rawName: string;
  year?: number;
  poster?: string;
  rating?: number;
  categoryId: string;
  ext?: string;
  added?: number;
  tmdb?: string;
  backdrop?: string;
  score?: number; // spotlight score (popularity / quality of the entry)
  url?: string; // stream URL
  alternates?: Movie[]; // other versions of the same title (duplicates)
};

export type Episode = {
  id: string;
  title: string;
  season: number;
  episode: number;
  ext?: string;
  plot?: string;
  image?: string;
  duration?: string;
  url?: string;
  altUrl?: string;
  container?: string;
};

export type Series = {
  kind: 'series';
  id: string;
  name: string;
  rawName: string;
  year?: number;
  poster?: string;
  backdrop?: string;
  rating?: number;
  plot?: string;
  categoryId: string;
  added?: number;
  tmdb?: string;
  score?: number;
  // only for M3U sources (episodes are in the catalog)
  episodes?: Episode[];
  alternates?: Series[];
};

export type Item = LiveChannel | Movie | Series;

export type Catalog = {
  loadedAt: number;
  categories: Record<Kind, Category[]>;
  live: LiveChannel[];
  movies: Movie[];
  series: Series[];
};

export type CastMember = { name: string; role?: string };

export type MovieInfo = {
  plot?: string;
  castList?: CastMember[];
  crew?: { role: string; names: string[] }[];
  age?: string;
  originalTitle?: string;
  country?: string;
  genre?: string;
  cast?: string;
  director?: string;
  duration?: string;
  backdrop?: string;
  rating?: number;
  year?: number;
  trailer?: string;
};

export type SeriesInfo = {
  plot?: string;
  genre?: string;
  cast?: string;
  backdrop?: string;
  rating?: number;
  year?: number;
  seasons: number[];
  episodes: Episode[];
};

export type EpgEntry = {
  title: string;
  start: number; // ms
  end: number; // ms
  description?: string;
};

export type AccountInfo = {
  status?: string;
  expires?: number; // ms
  maxConnections?: number;
  activeConnections?: number;
};

export type HistoryEntry = {
  key: string; // e.g. movie:123 or episode:456
  kind: 'movie' | 'episode' | 'live';
  itemId: string;
  seriesId?: string;
  title: string;
  image?: string;
  position: number; // seconds
  duration: number; // seconds
  updatedAt: number;
};
