// Many IPTV panels sit behind Cloudflare and reject unknown clients or
// short bursts of requests (HTTP 520/522/429). We send a common player
// User-Agent and retry transient errors with backoff.
export const USER_AGENT = 'IPTVSmartersPlayer';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526]);

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function friendlyError(e: unknown): string {
  if (e instanceof HttpError) {
    if (e.status === 401 || e.status === 403) return 'Zugang abgelehnt. Bitte Benutzername und Passwort prüfen.';
    if (e.status === 404) return 'Nicht gefunden. Bitte die Server-Adresse prüfen.';
    if (e.status >= 520 && e.status <= 526)
      return `Der Server des Anbieters ist gerade nicht erreichbar (HTTP ${e.status}). Bitte gleich nochmal versuchen.`;
    if (e.status === 429) return 'Zu viele Anfragen. Bitte kurz warten und erneut versuchen.';
    return `Der Server antwortet mit HTTP ${e.status}.`;
  }
  const msg = e instanceof Error ? e.message : String(e);
  if (/abort|timeout/i.test(msg)) return 'Zeitüberschreitung. Der Server antwortet nicht.';
  if (/network request failed|failed to fetch/i.test(msg)) return 'Keine Verbindung zum Server. Internet und Server-Adresse prüfen.';
  return msg || 'Unbekannter Fehler';
}

type Options = {
  retries?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export async function fetchText(url: string, opts: Options = {}): Promise<string> {
  const { retries = 3, timeoutMs = 30000 } = opts;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (opts.signal?.aborted) throw new Error('aborted');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener('abort', onAbort);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
        signal: controller.signal,
      });
      if (!res.ok) {
        const err = new HttpError(res.status, `HTTP ${res.status}`);
        if (!RETRYABLE.has(res.status) || attempt === retries) throw err;
        lastError = err;
      } else {
        return await res.text();
      }
    } catch (e) {
      if (e instanceof HttpError && !RETRYABLE.has(e.status)) throw e;
      if (opts.signal?.aborted) throw e;
      lastError = e;
      if (attempt === retries) throw e;
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
    await sleep(600 * Math.pow(2, attempt) + Math.random() * 300);
  }
  throw lastError;
}

export async function fetchJson<T = any>(url: string, opts: Options = {}): Promise<T> {
  const text = await fetchText(url, opts);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Ungültige Antwort vom Server.');
  }
}

/** Runs async tasks with a concurrency limit (used for EPG lookups). */
export function createLimiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => {
    if (active >= max) return;
    const run = queue.shift();
    if (run) run();
  };
  return function limit<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        active++;
        task()
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      });
      next();
    });
  };
}
