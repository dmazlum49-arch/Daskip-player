// Client for the DASKIP Base44 backend (same backend as the DASKIP web app).
// All functions are public and identify the caller by device (MAC + key), no login.
import { getDevice, type Device } from './device';

export const FUNCTIONS_BASE = 'https://daskip-stream-hub.base44.app/functions';
export const APP_ID = '6aecfb451c33b77222b36111';
const SIGN_URL = `https://daskip-stream-hub.base44.app/api/apps/${APP_ID}/integration-endpoints/Core/CreateFileSignedUrl`;

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function apiMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return 'Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.';
    if (e.status === 403 && /registriert/i.test(e.message)) return 'Dieses Gerät ist noch nicht verbunden.';
    return e.message || `Serverfehler (HTTP ${e.status}).`;
  }
  const msg = e instanceof Error ? e.message : String(e);
  if (/network request failed|failed to fetch/i.test(msg)) return 'Keine Verbindung. Bitte Internet prüfen.';
  if (/abort|timeout/i.test(msg)) return 'Zeitüberschreitung. Der Server antwortet nicht.';
  return msg || 'Unbekannter Fehler. Bitte versuche es erneut.';
}

export async function invoke<T = any>(
  name: string,
  payload: Record<string, unknown> = {},
  opts: { timeoutMs?: number; device?: Device } = {}
): Promise<T> {
  const device = opts.device ?? (await getDevice());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 60000);
  try {
    const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...payload, device }),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) throw new ApiError(res.status, data?.error || `HTTP ${res.status}`, data?.code);
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

/** Signs a private file URI (used for the separate movies file). */
export async function signFile(fileUri: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(SIGN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_uri: fileUri, expires_in: 3600 }),
    });
    if (res.ok) {
      const j = await res.json();
      if (j?.signed_url) return j.signed_url;
    }
  }
  throw new ApiError(400, 'Die Filmliste konnte nicht freigegeben werden.');
}
