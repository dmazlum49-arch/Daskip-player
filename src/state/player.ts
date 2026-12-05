import type { useRouter } from 'expo-router';
import type { HistoryEntry, LiveChannel } from '../lib/types';
import type { StreamRequest } from './AppContext';

type Router = ReturnType<typeof useRouter>;

export type PlayerPayload = {
  request: StreamRequest;
  startAt?: number; // seconds
  history?: Pick<HistoryEntry, 'kind' | 'itemId' | 'seriesId' | 'title' | 'image'>;
  // For live TV: the list to zap through with up/down
  channels?: LiveChannel[];
  channelIndex?: number;
  // For series: next episode to auto-play
  next?: () => PlayerPayload | null;
};

let pending: PlayerPayload | null = null;

export function openPlayer(router: Router, payload: PlayerPayload) {
  pending = payload;
  router.push('/player');
}

export function takePlayerPayload(): PlayerPayload | null {
  return pending;
}
