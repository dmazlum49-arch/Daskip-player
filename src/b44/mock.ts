// Demo catalog for the local design preview (EXPO_PUBLIC_MOCK=1). Not used in app builds.
import type { Catalog } from '../lib/types';
import type { Playlist } from './playlists';

export const mockPlaylist: Playlist = { id: 'mock', name: 'Demo', kind: 'xtream', catalog_uri: 'mock', status: 'connected', live_count: 120, movie_count: 300, series_count: 60 };

const names = ['Die Kanarischen Inseln', 'A Dog\'s Perfect Christmas', 'Super Mega Cakes MX', 'The Godfather', 'Almost Us', 'Seven Dials', 'Heat', 'Dark', 'Brothers', 'Ben Hur', 'Interstellar', 'Arrival'];
export function mockCatalog(): Catalog {
  const movies = Array.from({ length: 300 }, (_, i) => ({ kind: 'movie' as const, id: `m${i}`, name: names[i % names.length] + (i >= names.length ? ` ${i}` : ''), rawName: '', year: 2000 + (i % 26), categoryId: i % 3 ? 'Action' : 'Drama', added: 1_800_000_000 - i * 1000, score: 50 - (i % 40), rating: 7.4, poster: i < 30 ? `http://localhost:8765/p${i % 3}.jpg` : undefined, backdrop: i < 10 ? `http://localhost:8765/b.jpg` : undefined }));
  const series = Array.from({ length: 60 }, (_, i) => ({ kind: 'series' as const, id: `s${i}`, name: `Serie ${names[i % names.length]}`, rawName: '', year: 2025, categoryId: 'Series 2026', added: 1_800_000_000 - i * 1000, score: 40 - i, poster: `http://localhost:8765/p${i % 3}.jpg` }));
  const live = Array.from({ length: 120 }, (_, i) => ({ kind: 'live' as const, id: `c${i}`, name: i % 3 ? `RTL ${i}` : `Sky Sport ${i} HD`, rawName: '', categoryId: i % 3 ? 'DE | Vollprogramm' : 'DE | Sport', quality: (i % 3 ? undefined : 'HD') as any, num: i + 1, url: 'x' }));
  return {
    loadedAt: Date.now(),
    categories: {
      live: [{ id: 'DE | Vollprogramm', rawName: 'DE | Vollprogramm', name: 'Vollprogramm', kind: 'live', count: 80 }, { id: 'DE | Sport', rawName: 'DE | Sport', name: 'Sport', kind: 'live', count: 40 }],
      movie: [{ id: 'Action', rawName: 'Action', name: 'Action', kind: 'movie', count: 200 }, { id: 'Drama', rawName: 'Drama', name: 'Drama', kind: 'movie', count: 100 }],
      series: [{ id: 'Series 2026', rawName: 'Series 2026', name: 'Series 2026', kind: 'series', count: 60 }],
    },
    live, movies, series,
  };
}
