import type { Quality } from './types';

// Country / language / provider prefixes that often appear in front of titles,
// e.g. "DE - Title", "DE: Title", "|DE| Title", "[TR] Title", "PPV| Boxing".
const PREFIX_CODES = new Set([
  'DE', 'AT', 'CH', 'EN', 'UK', 'GB', 'US', 'USA', 'TR', 'FR', 'IT', 'ES', 'NL', 'PL', 'PT', 'BR', 'RO',
  'RU', 'AR', 'ARA', 'KU', 'KUR', 'AL', 'ALB', 'EX', 'YU', 'EXYU', 'GR', 'BG', 'HR', 'RS', 'BA', 'HU',
  'CZ', 'SK', 'SE', 'NO', 'DK', 'FI', 'IR', 'IN', 'PK', 'AF', 'MA', 'DZ', 'TN', 'EG', 'LB', 'SY', 'IQ',
  'MULTI', 'MULTISUB', 'VOD', 'PPV', 'NF', 'NETFLIX', 'AMZ', 'DSNP', 'APTV', '4K', 'UHD', 'FHD', 'HD',
  'SD', 'LAT', 'CA', 'AU', 'IE', 'SC', 'ITA', 'GER', 'ENG', 'FRA', 'ESP', 'TUR', 'POL', 'ROM', 'RUS',
]);

const SUPERSCRIPT_MAP: Record<string, string> = {
  'ᵁ': 'U', 'ᴴ': 'H', 'ᴰ': 'D', 'ᶠ': 'F', 'ˢ': 'S', 'ᴿ': 'R', 'ᴬ': 'A', 'ᵂ': 'W', 'ᴷ': 'K', '⁴': '4',
  '⁶': '6', '⁰': '0', 'ᴾ': 'P', 'ᴱ': 'E', 'ⱽ': 'V', 'ᶜ': 'C',
};

const DECORATION = /[✪★☆◉●•◆◇■□▶►⚡✔✓❤♥⭐🔴🟢🔵⚽🏀🎬🎥📺🇩-🇿]+/gu;

function deSuperscript(s: string): string {
  let out = '';
  for (const ch of s) out += SUPERSCRIPT_MAP[ch] ?? ch;
  return out;
}

export function detectQuality(raw: string): Quality {
  const s = deSuperscript(raw).toUpperCase();
  if (/\b(4K|UHD|2160P?)\b/.test(s)) return '4K';
  if (/\b(FHD|1080P?)\b/.test(s)) return 'FHD';
  if (/\b(HD|720P?)\b/.test(s)) return 'HD';
  if (/\bSD\b/.test(s)) return 'SD';
  return undefined;
}

const QUALITY_TOKENS =
  /\b(4K|UHD|FHD|HD|SD|HEVC|H\.?265|H\.?264|x265|x264|1080P?|720P?|2160P?|60\s?FPS|50\s?FPS|HDR10?\+?|HDR|DOLBY(\s?VISION)?|RAW|BACKUP|MULTI(-?SUB)?|VIP|PLUS\+?)\b/gi;

function stripPrefixes(s: string): { rest: string; country?: string } {
  let country: string | undefined;
  let rest = s;
  for (let i = 0; i < 4; i++) {
    const before = rest;
    // |DE| , [DE], (DE), ┃DE┃
    let m = rest.match(/^\s*[|\[(┃]\s*([A-Za-z0-9+]{2,8})\s*[|\])┃]\s*[-:|]?\s*/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!country && /^[A-Z]{2,4}$/.test(code) && !['PPV', 'VOD', 'VIP', 'UHD', 'FHD'].includes(code)) country = code;
      rest = rest.slice(m[0].length);
    } else {
      // DE - Title, DE: Title, DE| Title, PPV| Title
      m = rest.match(/^\s*([A-Za-z0-9]{2,8})\s*(?:[|:]|\s[-–]\s)\s*/);
      if (m && PREFIX_CODES.has(m[1].toUpperCase())) {
        const code = m[1].toUpperCase();
        if (!country && /^[A-Z]{2,3}$/.test(code) && !['PPV', 'VOD', 'VIP', 'UHD', 'FHD', 'SD', 'HD'].includes(code)) country = code;
        rest = rest.slice(m[0].length);
      }
    }
    rest = rest.replace(/^[\s\-–:|]+/, '');
    if (rest === before) break;
  }
  return { rest, country };
}

function titleCaseIfShouting(s: string): string {
  const letters = s.replace(/[^A-Za-zÄÖÜäöüß]/g, '');
  if (letters.length < 6 || letters !== letters.toUpperCase()) return s;
  return s
    .split(/(\s+)/)
    .map((w) => {
      if (/^\s+$/.test(w)) return w;
      const plain = w.replace(/[^A-Za-zÄÖÜ]/g, '');
      // Keep short acronyms like MX, TV, USA, II, III
      if (plain.length <= 3 && !/^(THE|AND|DER|DIE|DAS|UND|EIN|VON|MIT|FOR|OF|IN|AM|IM)$/.test(plain)) return w;
      if (/^(I{1,3}|IV|VI{0,3}|IX|X)$/.test(plain)) return w;
      const lower = w.toLowerCase();
      return lower.replace(/^(\P{L}*)(\p{L})/u, (_, a, b) => a + b.toUpperCase());
    })
    .join('');
}

export type CleanResult = {
  name: string;
  year?: number;
  quality: Quality;
  country?: string;
};

export function cleanTitle(raw: string, opts: { kind?: 'live' | 'movie' | 'series' } = {}): CleanResult {
  if (!raw) return { name: '', quality: undefined };
  const quality = detectQuality(raw);
  let s = deSuperscript(raw).replace(DECORATION, ' ').replace(/\s+/g, ' ').trim();

  const pre = stripPrefixes(s);
  s = pre.rest;

  // Year: "Title (1972)", "Title - 2026", "Title 2026" (only at the end, for VOD)
  let year: number | undefined;
  if (opts.kind !== 'live') {
    const ym = s.match(/[\s\-–(\[]+((?:19|20)\d{2})[)\]]?\s*$/);
    if (ym) {
      const y = Number(ym[1]);
      const now = new Date().getFullYear() + 2;
      if (y >= 1900 && y <= now && s.length - ym[0].length >= 2) {
        year = y;
        s = s.slice(0, s.length - ym[0].length);
      }
    }
  }

  // Remove quality tokens and bracketed junk like [Multi-Sub], (DE)
  s = s.replace(/\[[^\]]*\]/g, ' ').replace(/\((?:DE|EN|GER|ENG|OmU|OV|Multi[^)]*)\)/gi, ' ');
  s = s.replace(QUALITY_TOKENS, ' ');
  s = s.replace(/\s+/g, ' ').replace(/[\s\-–:|,.]+$/g, '').replace(/^[\s\-–:|]+/, '').trim();

  if (opts.kind !== 'live') s = titleCaseIfShouting(s);
  if (!s) s = raw.trim();
  return { name: s, year, quality, country: pre.country };
}

export function cleanCategory(raw: string): { name: string; country?: string } {
  const r = cleanTitle(raw, { kind: 'live' });
  let name = r.name;
  const letters = name.replace(/[^A-Za-zÄÖÜäöüß]/g, '');
  if (letters.length > 3 && letters === letters.toUpperCase()) {
    name = name.toLowerCase().replace(/(^|[\s\-/&])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  }
  return { name, country: r.country };
}

/** Key used to detect duplicates of the same movie/series. */
export function dedupeKey(name: string, year?: number): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'and')
    .replace(/^(the|der|die|das|a|an)\s+/, '')
    .replace(/[^a-z0-9]+/g, '');
  return year ? `${base}#${year}` : base;
}

type Dedupable = { name: string; year?: number; tmdb?: string; poster?: string; rating?: number; added?: number };

function score(x: Dedupable): number {
  return (x.tmdb ? 4 : 0) + (x.poster ? 2 : 0) + (x.rating ? 1 : 0);
}

/**
 * Merges items that represent the same title (same tmdb id, or same
 * normalized name + year). The best entry is kept, the others become `alternates`.
 */
export function dedupe<T extends Dedupable & { alternates?: T[] }>(items: T[]): T[] {
  const byKey = new Map<string, T>();
  const order: string[] = [];
  const tmdbToKey = new Map<string, string>();
  for (const item of items) {
    let key = item.tmdb ? tmdbToKey.get(item.tmdb) : undefined;
    if (!key) {
      key = dedupeKey(item.name, item.year);
      // Same name without year should merge with the version that has a year
      if (!byKey.has(key) && !item.year) {
        const noYear = dedupeKey(item.name);
        key = noYear;
      }
    }
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...item, alternates: [] });
      order.push(key);
      if (item.tmdb) tmdbToKey.set(item.tmdb, key);
      continue;
    }
    const alt = { ...item, alternates: undefined };
    if (score(item) > score(existing)) {
      const { alternates = [] } = existing;
      const promoted = { ...item, alternates: [...alternates, { ...existing, alternates: undefined }] } as T;
      if (!promoted.added || (existing.added && existing.added > promoted.added)) promoted.added = existing.added ?? promoted.added;
      byKey.set(key, promoted);
    } else {
      existing.alternates = [...(existing.alternates ?? []), alt as T];
      if (item.added && (!existing.added || item.added > existing.added)) existing.added = item.added;
    }
    if (item.tmdb) tmdbToKey.set(item.tmdb, key);
  }
  return order.map((k) => byKey.get(k)!);
}
