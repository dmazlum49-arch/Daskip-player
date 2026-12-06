import { invoke } from './api';
import type { Device } from './device';

export type Playlist = {
  id: string;
  name: string;
  kind: 'xtream' | 'm3u';
  server_url?: string;
  username?: string;
  catalog_uri?: string;
  movies_uri?: string;
  status?: string;
  status_message?: string;
  expires_date?: string;
  max_connections?: number | null;
  live_count?: number;
  movie_count?: number;
  series_count?: number;
  last_sync?: string;
  updated_date?: string;
};

export type XtreamCredentials = { kind: 'xtream'; server: string; username: string; password: string } | { kind: 'm3u' };

export async function listPlaylists(device?: Device): Promise<Playlist[]> {
  const data = await invoke<{ playlists: Playlist[] }>('iptvPlaylists', { action: 'list' }, { device });
  return data?.playlists ?? [];
}

export async function catalogSignedUrl(playlistId: string): Promise<string> {
  const data = await invoke<{ signed_url: string }>('iptvPlaylists', { action: 'catalog', playlistId });
  return data.signed_url;
}

const credCache = new Map<string, Promise<XtreamCredentials>>();
/** Provider credentials of a linked playlist (lets the app call the provider directly, like the iOS bridge). */
export function playlistCredentials(playlistId: string): Promise<XtreamCredentials> {
  let p = credCache.get(playlistId);
  if (!p) {
    p = invoke<XtreamCredentials>('iptvPlaylists', { action: 'credentials', playlistId });
    p.catch(() => credCache.delete(playlistId));
    credCache.set(playlistId, p);
  }
  return p;
}

export async function deletePlaylist(playlistId: string, device?: Device) {
  await invoke('iptvPlaylists', { action: 'delete', playlistId }, { device });
  credCache.delete(playlistId);
}

type ImportResult = { playlist: Playlist; counts?: { live?: number; movies?: number; series?: number } };

/**
 * Connects an Xtream account: first tries to take over an already imported playlist with the
 * same credentials (fast, no provider call), otherwise lets the server import it.
 */
export async function connectXtream(
  input: { server: string; username: string; password: string; name?: string },
  device?: Device
): Promise<ImportResult & { restored?: boolean }> {
  const restored = await invoke<{ playlist: Playlist | null; restored?: boolean; counts?: any }>(
    'iptvRestore',
    { server: input.server, username: input.username, password: input.password, verification: { verified: false } },
    { device }
  ).catch(() => null);
  if (restored?.playlist) return { playlist: restored.playlist, counts: restored.counts, restored: true };
  return invoke<ImportResult>(
    'iptvImport',
    { kind: 'xtream', server: input.server, username: input.username, password: input.password, name: input.name },
    { device, timeoutMs: 300000 }
  );
}

export async function connectM3u(input: { url: string; name?: string }, device?: Device): Promise<ImportResult> {
  return invoke<ImportResult>('iptvImport', { kind: 'm3u', url: input.url, source_url: input.url, name: input.name }, { device, timeoutMs: 300000 });
}

/** Re-imports an existing playlist (fresh catalog from the provider). */
export async function refreshPlaylist(playlistId: string): Promise<ImportResult> {
  return invoke<ImportResult>('iptvImport', { playlistId }, { timeoutMs: 300000 });
}
