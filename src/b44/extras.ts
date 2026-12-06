// Optional services of the DASKIP backend (same as the web app). If one fails, screens stay usable.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { invoke } from './api';
import { providerEpisodeName, youtubeId } from './text';

export { providerEpisodeName, youtubeId };

// ---------- small persistent cache ----------
const stores = new Map<string, Promise<Record<string, any>>>();
function store(name: string) {
  let p = stores.get(name);
  if (!p) {
    p = AsyncStorage.getItem(`daskip.${name}.v1`)
      .then((v) => (v ? JSON.parse(v) : {}))
      .catch(() => ({}));
    stores.set(name, p);
  }
  return p;
}
async function remember(name: string, key: string, value: any, limit = 300) {
  const s = await store(name);
  s[key] = value;
  const keys = Object.keys(s);
  if (keys.length > limit) for (const k of keys.slice(0, keys.length - limit)) delete s[k];
  AsyncStorage.setItem(`daskip.${name}.v1`, JSON.stringify(s)).catch(() => {});
}

// ---------- trailer ----------
export type TrailerSource = { kind: 'youtube'; id: string } | { kind: 'file'; url: string };

export function trailerSource(value?: string): TrailerSource | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const id = youtubeId(raw);
  if (id) return { kind: 'youtube', id };
  if (/^https?:\/\//i.test(raw) && /\.(mp4|m4v|webm|mov|m3u8)(\?.*)?$/i.test(raw)) return { kind: 'file', url: raw };
  return null;
}

const trailerMem = new Map<string, Promise<TrailerSource | null>>();
export function findTrailer(input: { title: string; year?: number; kind: 'movie' | 'series'; originalTitle?: string }): Promise<TrailerSource | null> {
  const key = `${input.kind}|${input.title}|${input.year || ''}`.toLowerCase();
  let p = trailerMem.get(key);
  if (!p) {
    p = (async () => {
      const saved = (await store('trailers'))[key];
      if (saved) return saved as TrailerSource;
      const data = await invoke<{ videoId?: string }>('trailerLookup', input, { timeoutMs: 20000 }).catch(() => null);
      if (!data?.videoId) return null;
      const src: TrailerSource = { kind: 'youtube', id: data.videoId };
      remember('trailers', key, src);
      return src;
    })();
    trailerMem.set(key, p);
  }
  return p;
}

// ---------- cast photos ----------
const photoMem = new Map<string, string>();
export async function castPhotos(names: string[]): Promise<Record<string, string>> {
  const list = [...new Set(names.map((n) => String(n || '').trim()).filter(Boolean))];
  const saved = await store('castPhotos');
  const missing = list.filter((n) => !photoMem.has(n) && saved[n] === undefined);
  if (missing.length) {
    const data = await invoke<{ photos: Record<string, string> }>('castPhotos', { names: missing.slice(0, 24) }, { timeoutMs: 20000 }).catch(() => null);
    for (const n of missing.slice(0, 24)) {
      const url = data?.photos?.[n] ?? '';
      photoMem.set(n, url);
      remember('castPhotos', n, url, 600);
    }
  }
  const out: Record<string, string> = {};
  for (const n of list) {
    const v = photoMem.get(n) ?? saved[n];
    if (v) out[n] = v;
  }
  return out;
}

// ---------- plot translation ----------
export const LANG_NAMES: Record<string, string> = {
  de: 'German',
  ku: 'Kurmanji Kurdish',
  ckb: 'Sorani Kurdish',
  tr: 'Turkish',
  ar: 'Arabic',
  fr: 'French',
  es: 'Spanish',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  pl: 'Polish',
  ru: 'Russian',
  sq: 'Albanian',
  hr: 'Croatian',
  sr: 'Serbian',
  bs: 'Bosnian',
};

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const GERMAN_HINT = /\b(der|die|das|und|ist|nicht|mit|ein|eine|sich|auf|für|wird|seine|ihre|nach)\b/gi;
/** Texts that already look German are not sent for translation. */
const looksGerman = (t: string) => (t.match(GERMAN_HINT)?.length ?? 0) >= 3;

/** Translates texts into the app language (batches of 12). Returns the translation or the original. */
export async function translateTexts(lang: string, texts: string[]): Promise<string[]> {
  lang = require('../i18n').currentLang ?? lang;
  if (lang === 'en' || !LANG_NAMES[lang]) return texts;
  const bucketName = `plots-${lang}`;
  const saved = await store(bucketName);
  const entries = texts
    .map((text) => ({ key: hash(text), text }))
    .filter((e) => e.text && e.text.length > 20 && !saved[e.key] && !(lang === 'de' && looksGerman(e.text)));
  for (let i = 0; i < entries.length && i < 40; i += 12) {
    const batch = entries.slice(i, i + 12);
    const data = await invoke<{ translations: { key: string; text: string }[] }>(
      'translatePlots',
      { language: LANG_NAMES[lang], texts: batch },
      { timeoutMs: 40000 }
    ).catch(() => null);
    for (const t of data?.translations ?? []) {
      if (t?.key && t?.text) {
        saved[t.key] = t.text;
        remember(bucketName, t.key, t.text, 800);
      }
    }
  }
  return texts.map((t) => saved[hash(t)] || t);
}

// ---------- episode names ----------
export async function episodeNames(input: { title: string; year?: number; season: number; numbers: number[]; lang: string }): Promise<Record<number, string>> {
  const language = LANG_NAMES[input.lang] ?? (input.lang === 'en' ? 'English' : undefined);
  if (!language || !input.numbers.length) return {};
  const key = `${input.lang}|${input.title.toLowerCase()}|s${input.season}`;
  const saved = (await store('episodeNames'))[key] as { names: Record<number, string>; asked: number[] } | undefined;
  const asked = new Set(saved?.asked ?? []);
  const missing = input.numbers.filter((n) => !asked.has(n)).slice(0, 40);
  const names: Record<number, string> = { ...(saved?.names ?? {}) };
  if (missing.length) {
    const data = await invoke<{ episodes: { number: number; name: string }[] }>(
      'episodeNames',
      { title: input.title, year: input.year, season: input.season, numbers: missing, language },
      { timeoutMs: 40000 }
    ).catch(() => null);
    if (data) {
      for (const e of data.episodes ?? []) if (e?.number && e?.name) names[e.number] = e.name;
      remember('episodeNames', key, { names, asked: [...asked, ...missing] }, 200);
    }
  }
  return names;
}

// ---------- person ----------
export type PersonInfo = {
  person: { id?: string; name: string; description?: string; bio?: string; image?: string; birthDate?: string; birthPlace?: string } | null;
  filmography: { title: string; year?: number; character?: string }[];
};
const personMem = new Map<string, Promise<PersonInfo>>();
export function personInfo(name: string, id = ''): Promise<PersonInfo> {
  const key = id || name.toLowerCase();
  let p = personMem.get(key);
  if (!p) {
    p = invoke<PersonInfo>('personInfo', { name, id }, { timeoutMs: 30000 });
    p.catch(() => personMem.delete(key));
    personMem.set(key, p);
  }
  return p;
}
