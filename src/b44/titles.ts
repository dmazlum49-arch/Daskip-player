// Ported 1:1 from the DASKIP web app (src/lib/displayTitle.js, src/lib/spotlight.js, src/lib/channelQuality.js).

const YEAR_IN_BRACKETS = /[(\[|]\s*((?:19|20)\d{2})\s*[)\]|]/g;
const LANG_MARKER = /\|\s*[A-Za-z]{2,4}\s*\||[([|]\s*[A-Za-z]{2,4}\s*[)\]|]/g;
const NOISE = /\b(\d{3,4}p|4k|8k|uhd|fhd|hd|sd|hdr|hevc|x26[45]|h\.?26[45]|aac|ac3|ddp?5[._]1|web-?dl|webrip|blu-?ray|brrip|hdtv|dvdrip|multi|dual|dub|dubbed|sub|subbed|ger|eng|uncut|original)\b/gi;
const LANG_SUFFIX = /[._\-–]\s*(?:de|deu|ger|en|eng|tr|tur|fr|fra|fre|it|ita|es|esp|pt|por|nl|nld|pl|pol|ru|rus|ar|ara|ku|kur|ckb|sq|alb|hr|hrv|sr|srp|bs|bos)\s*$/i;
const LANG_WORD = /\s+(?:german|deutsch|english|englisch|turkish|french|italian|spanish)\s*$/i;
const ARTICLE_AFTER_COMMA = /^(.*\S)\s*,\s*(the|a|an)\s*$/i;

export function displayTitle(raw: string, fallbackYear: number | null = null): { title: string; year: number | null } {
  const original = String(raw || '').replace(/\s+/g, ' ').trim();
  let year = Number(fallbackYear) || null;
  if (!original) return { title: '', year };
  let title = original.replace(YEAR_IN_BRACKETS, (_m, found) => {
    if (!year) year = Number(found);
    return ' ';
  });
  title = title
    .replace(LANG_MARKER, ' ')
    .replace(NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LANG_SUFFIX, '')
    .replace(LANG_WORD, '')
    .replace(/[\s._\-–|:·]+$/g, '')
    .trim();
  const flipped = title.match(ARTICLE_AFTER_COMMA);
  if (flipped) title = `${flipped[2]} ${flipped[1]}`;
  return { title: title || original, year };
}

const JUNK = /(\|\s*[A-Z]{2,4}\s*\||\[[A-Z]{2,4}\]|\b(4K|8K|UHD|FHD|HD|SD|HEVC|HDR|CAM|TS|DUB|DUAL|MULTI|GER|ENG|VOE|SUB|UNCUT)\b|(amazon|netflix|disney|apple|hbo|sky)\s*(original|originals|exclusive)|^\s*[A-Z]{2,3}\s*-\s)/i;
const NON_LATIN = /[ऀ-෿฀-໿က-႟ក-៿぀-ヿ㐀-鿿가-힯]/;

export function spotlightScore(item: { title?: string; popularity?: number; poster?: string; backdrop?: string; description?: string; year?: number | null }): number {
  const title = String(item?.title || '');
  const rating = Number(item?.popularity) || 0;
  let score = rating > 0 ? Math.min(rating, 10) * 4 : 0;
  if (!title.trim()) return -100;
  if (JUNK.test(title)) score -= 26;
  if (NON_LATIN.test(title)) score -= 34;
  if (title.length < 3) score -= 12;
  if (item.poster) score += 6;
  if (item.backdrop) score += 2;
  if (String(item.description || '').length > 80) score += 5;
  if (Number(item.year) >= 1930) score += 4;
  return score;
}

const QUALITY = [
  { label: '4K', test: /\b(uhd|4k)\b/i },
  { label: 'FHD', test: /\bfhd\b/i },
  { label: 'HD', test: /\bhd\b/i },
];
export function channelQuality(name: string): string {
  return QUALITY.find((q) => q.test.test(String(name || '')))?.label || '';
}
