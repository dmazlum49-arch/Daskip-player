import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync, Gunzip, DecodeUTF8 } from 'fflate';
import { CatalogSplitter } from '../src/b44/jsonStream';
import { displayTitle, spotlightScore } from '../src/b44/titles';

const catalog = {
  kind: 'xtream', name: 'Test {x} "q"', generated: '2026-11-17T16:26:11.000Z',
  channels: Array.from({ length: 500 }, (_, i) => ({ id: `xt-live-${i}`, name: `|DE| Sender ${i} {"]}`, category: 'DE | Sport', number: i + 1, logo: '', streamUrl: `http://x/live/u/p/${i}.m3u8`, epg: [] })),
  movies: Array.from({ length: 300 }, (_, i) => ({ id: `xt-vod-${i}`, type: 'movie', title: `Film ${i} (2024) 4K`, year: null, genres: ['✪ ACTION'], description: 'a\\"b}{', poster: 'p', streamUrl: `http://x/movie/u/p/${i}.mkv` })),
  series: [{ id: 'xt-series-1', type: 'series', title: 'Dark', seasons: [{ number: 1, episodes: [{ id: 'e1', season: 1, number: 1, title: 'Pilot' }] }] }],
};

test('splitter parses all elements across tiny chunk boundaries (gzip + utf8 streaming)', () => {
  const bytes = gzipSync(new TextEncoder().encode(JSON.stringify(catalog)));
  const got = { channels: 0, movies: 0, series: 0 } as Record<string, number>;
  let lastSeries: any = null;
  const sp = new CatalogSplitter((a, it) => { got[a]++; if (a === 'series') lastSeries = it; });
  const dec = new DecodeUTF8((t) => sp.push(t));
  const gz = new Gunzip((d, f) => dec.push(d, f));
  for (let i = 0; i < bytes.length; i += 7) gz.push(bytes.subarray(i, i + 7), i + 7 >= bytes.length);
  assert.deepEqual(got, { channels: 500, movies: 300, series: 1 });
  assert.equal(lastSeries.seasons[0].episodes[0].title, 'Pilot');
  assert.equal(sp.meta.kind, 'xtream');
  assert.equal(sp.meta.name, 'Test {x} "q"'.replace(/"/g, '\\"'));
});

test('displayTitle like the web app', () => {
  assert.deepEqual(displayTitle('BROTHERS (2026)_DE'), { title: 'BROTHERS', year: 2026 });
  assert.deepEqual(displayTitle('Brothers, The', 1999), { title: 'The Brothers', year: 1999 });
  assert.equal(displayTitle('|DE| Der Pate 4K').title, 'Der Pate');
  assert.ok(spotlightScore({ title: 'AZ - love', popularity: 9 }) < spotlightScore({ title: 'Love', popularity: 9, poster: 'x' }));
});

import { providerEpisodeName, youtubeId } from '../src/b44/text';
test('episode names and trailer ids like the web app', () => {
  assert.equal(providerEpisodeName('S02E01'), '');
  assert.equal(providerEpisodeName('DE - The Rookie - S02E01 - Impact', 'The Rookie'), 'Impact');
  assert.equal(providerEpisodeName('The Rookie 2x01 Impact 1080p', 'The Rookie'), 'Impact');
  assert.equal(providerEpisodeName('Folge 3'), '');
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
});

import { translate } from '../src/i18n/index';
test('translations fall back like the web app', () => {
  assert.equal(translate('de', 'nav.movies'), 'Filme');
  assert.equal(translate('tr', 'detail.play'), 'Oynat');
  assert.equal(translate('tr', 'settings.adultHide'), 'Hide adult categories');
  assert.equal(translate('de', 'live.count', { n: 5 }), '5 Sender');
});
