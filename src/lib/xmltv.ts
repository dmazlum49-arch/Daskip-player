import type { EpgEntry } from './types';

/** Parses XMLTV time like "20261205200000 +0100" into ms. */
export function parseXmltvTime(s: string): number {
  const m = s.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/);
  if (!m) return NaN;
  const [, y, mo, d, h, mi, se = '00', tz] = m;
  let t = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
  if (tz) {
    const sign = tz[0] === '-' ? -1 : 1;
    const off = sign * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(3, 5)));
    t -= off * 60000;
  }
  return t;
}

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * Lightweight XMLTV parser. Only keeps programmes in the window
 * [now - 2h, now + 24h] to keep memory low on TV boxes.
 */
export function parseXmltv(xml: string, now = Date.now()): Map<string, EpgEntry[]> {
  const from = now - 2 * 3600_000;
  const to = now + 24 * 3600_000;
  const out = new Map<string, EpgEntry[]>();
  const re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const attrs = m[1];
    const start = parseXmltvTime(attrs.match(/start="([^"]+)"/)?.[1] ?? '');
    const end = parseXmltvTime(attrs.match(/stop="([^"]+)"/)?.[1] ?? '');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < from || start > to) continue;
    const channel = decodeEntities(attrs.match(/channel="([^"]+)"/)?.[1] ?? '');
    if (!channel) continue;
    const title = decodeEntities(m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '');
    const desc = m[2].match(/<desc[^>]*>([\s\S]*?)<\/desc>/)?.[1];
    const list = out.get(channel) ?? [];
    list.push({ title, start, end, description: desc ? decodeEntities(desc) : undefined });
    out.set(channel, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.start - b.start);
  return out;
}

export function currentAndNext(list: EpgEntry[] | undefined, now = Date.now()) {
  if (!list?.length) return { now: undefined, next: undefined };
  const idx = list.findIndex((e) => e.start <= now && e.end > now);
  if (idx === -1) {
    const upcoming = list.find((e) => e.start > now);
    return { now: undefined, next: upcoming };
  }
  return { now: list[idx], next: list[idx + 1] };
}
