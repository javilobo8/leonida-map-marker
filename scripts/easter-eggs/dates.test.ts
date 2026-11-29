import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDiscoveredAt, extractPageDates, usableDate, type PageDates } from './dates.ts';
import type { EasterEgg, EasterEggsDocument } from '../../src/eggs/types.ts';

const NOW = Date.UTC(2026, 10, 29);
const day = (iso: string) => Date.parse(iso);

test('reads article:published_time in either attribute order', () => {
  const a = extractPageDates(
    '<meta property="article:published_time" content="2026-11-19T15:05:20+00:00"><meta property="article:modified_time" content="2026-11-20T10:00:00+00:00">',
    NOW,
  );
  assert.equal(a.published, day('2026-11-19T15:05:20+00:00'));
  assert.equal(a.modified, day('2026-11-20T10:00:00+00:00'));
  const b = extractPageDates('<meta content="2026-11-21T13:10:57Z" property="article:published_time" />', NOW);
  assert.equal(b.published, day('2026-11-21T13:10:57Z'));
});

test('reads JSON-LD, including @graph', () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Article","datePublished":"2026-11-22T14:33:38+00:00","dateModified":"2026-11-23T09:00:00+00:00"}]}</script>`;
  const dates = extractPageDates(html, NOW);
  assert.equal(dates.published, day('2026-11-22T14:33:38+00:00'));
  assert.equal(dates.modified, day('2026-11-23T09:00:00+00:00'));
});

test('takes a <time> only when it is marked as the publication date', () => {
  assert.equal(extractPageDates('<time datetime="2026-11-25T10:00:00Z">comment</time>', NOW).published, null);
  assert.equal(
    extractPageDates('<time itemprop="datePublished" datetime="2026-11-25T10:00:00Z">25 Nov</time>', NOW).published,
    day('2026-11-25T10:00:00Z'),
  );
});

test('ignores dates before the first trailer or in the future', () => {
  assert.equal(extractPageDates('<meta property="article:published_time" content="2019-01-01T00:00:00Z">', NOW).published, null);
  assert.equal(extractPageDates('<meta property="article:published_time" content="2027-05-01T00:00:00Z">', NOW).published, null);
  assert.equal(extractPageDates('<meta property="article:published_time" content="not a date">', NOW).published, null);
});

test('a page only dates its content when it was not reworked much later', () => {
  const published = day('2026-11-19T00:00:00Z');
  assert.equal(usableDate({ published, modified: null }), published);
  assert.equal(usableDate({ published, modified: published + 5 * 86_400_000 }), published);
  assert.equal(usableDate({ published, modified: published + 20 * 86_400_000 }), null);
  assert.equal(usableDate({ published: null, modified: published }), null);
});

function egg(id: string, urls: string[], discoveredAt: number | null = null): EasterEgg {
  const l = { es: id, en: id };
  return {
    id,
    status: 'confirmed',
    area: [],
    location: null,
    label: l,
    start: l,
    requirements: [],
    name: l,
    summary: l,
    steps: [],
    reward: null,
    notes: null,
    sources: urls.map((url) => ({ url, title: url, site: new URL(url).hostname })),
    aliases: [],
    discoveredAt,
    firstSeenAt: NOW,
    updatedAt: NOW,
  };
}

const doc = (eggs: EasterEgg[]): EasterEggsDocument => ({ version: 1, updatedAt: NOW, eggs, runs: [] });

test('the earliest page about the egg itself wins; hubs and list pages do not count', () => {
  const pages = new Map<string, PageDates>([
    ['https://a.example/one', { published: day('2026-11-21T00:00:00Z'), modified: null }],
    ['https://b.example/one', { published: day('2026-11-19T00:00:00Z'), modified: null }],
    ['https://hub.example/list', { published: day('2025-05-06T00:00:00Z'), modified: null }],
    ['https://list.example/many', { published: day('2026-11-18T00:00:00Z'), modified: null }],
  ]);
  const many = 'https://list.example/many';
  const dataset = doc([
    egg('one', ['https://a.example/one', 'https://b.example/one', 'https://hub.example/list', many]),
    egg('two', [many]),
    egg('three', [many]),
    egg('four', ['https://hub.example/list']),
  ]);
  const result = computeDiscoveredAt(dataset, pages, new Set(['https://hub.example/list']));
  assert.equal(result.get('one'), day('2026-11-19T00:00:00Z'));
  assert.equal(result.get('two'), null);
  assert.equal(result.get('four'), null);
});

test('a known date only ever moves earlier, unless reset', () => {
  const pages = new Map<string, PageDates>([['https://a.example/x', { published: day('2026-11-22T00:00:00Z'), modified: null }]]);
  const earlier = day('2026-11-20T00:00:00Z');
  const dataset = doc([egg('x', ['https://a.example/x'], earlier), egg('y', ['https://missing.example/y'], earlier)]);
  const sticky = computeDiscoveredAt(dataset, pages, new Set());
  assert.equal(sticky.get('x'), earlier);
  assert.equal(sticky.get('y'), earlier);
  const reset = computeDiscoveredAt(dataset, pages, new Set(), { reset: true });
  assert.equal(reset.get('x'), day('2026-11-22T00:00:00Z'));
  assert.equal(reset.get('y'), null);
});
