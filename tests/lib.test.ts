import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTitle, cleanCategory, dedupe } from '../src/lib/clean';
import { buildCatalogFromM3U } from '../src/lib/m3u';
import { parseXmltv, currentAndNext } from '../src/lib/xmltv';
import { xtreamFromUrl, normalizeServer } from '../src/lib/xtream';
import { prepareCatalog, search } from '../src/lib/catalog';

test('cleanTitle strips provider prefixes, quality and year', () => {
  const cases: [string, string, number | undefined, string?][] = [
    ["DE - A Dog's Perfect Christmas - 2026", "A Dog's Perfect Christmas", 2026],
    ['The Godfather (1972)', 'The Godfather', 1972],
    ['The Godfather - 1972', 'The Godfather', 1972],
    ['|DE| Der Pate [Multi-Sub] 4K', 'Der Pate', undefined],
    ['SUPER MEGA CAKES MX', 'Super Mega Cakes MX', undefined],
    ['[TR] Kurtlar Vadisi', 'Kurtlar Vadisi', undefined],
    ['Blade Runner 2049', 'Blade Runner 2049', undefined],
  ];
  for (const [raw, name, year] of cases) {
    const r = cleanTitle(raw, { kind: 'movie' });
    assert.equal(r.name, name, raw);
    assert.equal(r.year, year, raw);
  }
});

test('live names keep case and detect quality', () => {
  const r = cleanTitle('|DE| RTL ULTRA ᵁᴴᴰ', { kind: 'live' });
  assert.equal(r.name, 'RTL ULTRA');
  assert.equal(r.quality, '4K');
  assert.equal(r.country, 'DE');
  assert.equal(cleanTitle('PPV| BOXING 00:', { kind: 'live' }).name, 'BOXING 00');
  assert.equal(cleanTitle('DE: ZDF HD', { kind: 'live' }).name, 'ZDF');
});

test('cleanCategory', () => {
  assert.equal(cleanCategory('|DE| ✪ SERIES 2026').name, 'Series 2026');
  assert.equal(cleanCategory('|TR| ✪ AKSIYON-MACERA').name, 'Aksiyon-Macera');
});

test('dedupe merges same title in different categories', () => {
  const mk = (id: string, raw: string, extra: object = {}) => {
    const c = cleanTitle(raw, { kind: 'movie' });
    return { kind: 'movie' as const, id, rawName: raw, name: c.name, year: c.year, categoryId: id, ...extra };
  };
  const list = dedupe([
    mk('1', 'The Godfather - 1972'),
    mk('2', 'The Godfather (1972)', { poster: 'x', tmdb: '238' }),
    mk('3', 'TR: The Godfather 1972'),
    mk('4', 'Heat (1995)'),
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, '2');
  assert.equal(list[0].alternates!.length, 2);
});

test('M3U parsing classifies live, movies and series episodes', () => {
  const text = `#EXTM3U x-tvg-url="http://epg.example/guide.xml"
#EXTINF:-1 tvg-id="ard.de" tvg-logo="http://l/ard.png" group-title="DE | Vollprogramm",|DE| Das Erste HD
http://s/live/u/p/1.ts
#EXTINF:-1 tvg-logo="http://l/m.jpg" group-title="Filme 2026",DE - Heat - 1995
http://s/movie/u/p/10.mkv
#EXTINF:-1 group-title="Serien",Dark S01 E01
http://s/series/u/p/100.mp4
#EXTINF:-1 group-title="Serien",Dark S01 E02 Lügen
http://s/series/u/p/101.mp4
#EXTINF:-1 group-title="Serien",Dark S02E01
http://s/series/u/p/102.mp4
`;
  const { catalog, epgUrl } = buildCatalogFromM3U(text);
  assert.equal(epgUrl, 'http://epg.example/guide.xml');
  assert.equal(catalog.live.length, 1);
  assert.equal(catalog.live[0].name, 'Das Erste');
  assert.equal(catalog.live[0].epgId, 'ard.de');
  assert.equal(catalog.movies[0].name, 'Heat');
  assert.equal(catalog.movies[0].year, 1995);
  assert.equal(catalog.series.length, 1);
  assert.equal(catalog.series[0].episodes!.length, 3);
  assert.equal(catalog.series[0].episodes![1].title, 'Lügen');
  assert.equal(catalog.categories.series[0].count, 1);
  const prepared = prepareCatalog(catalog);
  assert.equal(search(prepared, 'dark').series.length, 1);
});

test('XMLTV parsing and now/next', () => {
  const now = Date.UTC(2026, 11, 5, 20, 30);
  const xml = `<tv><programme start="20261205200000 +0000" stop="20261205210000 +0000" channel="ard.de"><title lang="de">Tagesschau &amp; Wetter</title></programme>
<programme start="20261205210000 +0000" stop="20261205220000 +0000" channel="ard.de"><title>Tatort</title></programme></tv>`;
  const map = parseXmltv(xml, now);
  const cn = currentAndNext(map.get('ard.de'), now);
  assert.equal(cn.now?.title, 'Tagesschau & Wetter');
  assert.equal(cn.next?.title, 'Tatort');
});

test('Xtream helpers', () => {
  assert.deepEqual(xtreamFromUrl('http://host.tv:8080/get.php?username=a&password=b&type=m3u_plus'), {
    server: 'http://host.tv:8080', username: 'a', password: 'b',
  });
  assert.equal(normalizeServer('host.tv:8080/player_api.php?x=1'), 'http://host.tv:8080');
});
