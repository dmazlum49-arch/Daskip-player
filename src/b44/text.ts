// Pure text helpers (no native modules), ported from the DASKIP web app.

export function youtubeId(url: string): string | null {
  const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(String(url || '').trim()) ? String(url).trim() : null;
}


/** Episode name from a provider title — empty if the title is only a code like "S02E01". (web: episodeTitle.js) */
const CODES = [/\bS\s*\d{1,2}\s*[-·]?\s*E\s*\d{1,3}\b/i, /\b\d{1,2}\s*[xX]\s*\d{1,3}\b/];
const FALLBACK = /^(folge|episode|episodio|episódio|bölüm|aflevering|odcinek|серия|epizoda)\s*\d+$/i;
const NUMBERED = /^\d{1,3}\.?\s*(folge|episode|episodio|episódio|bölüm|aflevering|odcinek|серия|epizoda)$/i;
const EP_NOISE = /\b(?:2160p|1080p|720p|480p|4k|uhd|fhd|hd|sd|hevc|x26[45]|h\.?26[45]|aac|ac3|ddp?5[._]1|web-?dl|webrip|blu-?ray|brrip|hdtv|dubbed|subbed|multi)\b/gi;
const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trimEdges = (v: string) => String(v || '').replace(/^[\s\-–—|:·.]+|[\s\-–—|:·.]+$/g, '');

export function providerEpisodeName(title: string, seriesTitle = ''): string {
  let rest = String(title || '').trim();
  if (!rest) return '';
  for (const code of CODES) {
    const m = code.exec(rest);
    if (m) rest = rest.slice(m.index + m[0].length);
  }
  if (seriesTitle.trim()) rest = rest.replace(new RegExp(esc(seriesTitle.trim()), 'gi'), ' ');
  rest = trimEdges(rest.replace(EP_NOISE, ' ').replace(/\s+/g, ' ').replace(/(\s*[-–|:·]\s*)+$/g, ''));
  rest = trimEdges(rest.replace(/^[A-Z]{2,3}\s*[-–|:]\s*/, ''));
  rest = trimEdges(rest.replace(/^[[(|{]\s*[A-Za-z]{2,4}\s*[\])|}]\s*/, ''));
  if (!rest || FALLBACK.test(rest) || NUMBERED.test(rest)) return '';
  if (CODES.some((c) => c.test(rest))) return '';
  return rest;
}

