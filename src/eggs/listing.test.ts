import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupEggs, inBounds, passesToggles, sortEggs, type ListContext } from './listing.ts';
import type { EasterEgg } from './types.ts';

const noon = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

function egg(id: string, extra: Partial<EasterEgg> = {}): EasterEgg {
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
    sources: [],
    aliases: [],
    discoveredAt: null,
    firstSeenAt: noon('2026-11-27'),
    updatedAt: noon('2026-11-27'),
    ...extra,
  };
}

const ctx = (found: string[] = []): ListContext => ({
  isFound: (e) => found.includes(e.id),
  label: (e) => e.label.en,
  compare: (a, b) => a.localeCompare(b),
});

const ids = (eggs: EasterEgg[]) => eggs.map((e) => e.id);

test('discovery sorts put real dates first and undated eggs last, both ways', () => {
  const eggs = [
    egg('undated-a'),
    egg('old', { discoveredAt: noon('2026-11-18') }),
    egg('new', { discoveredAt: noon('2026-11-25') }),
    egg('undated-b'),
    egg('mid', { discoveredAt: noon('2026-11-20') }),
  ];
  assert.deepEqual(ids(sortEggs(eggs, 'discovered', ctx())), ['new', 'mid', 'old', 'undated-a', 'undated-b']);
  assert.deepEqual(ids(sortEggs(eggs, 'discoveredOld', ctx())), ['old', 'mid', 'new', 'undated-a', 'undated-b']);
});

test('pending first keeps found eggs at the bottom, then confirmed before unconfirmed', () => {
  const eggs = [egg('b'), egg('a', { status: 'unconfirmed' }), egg('c')];
  assert.deepEqual(ids(sortEggs(eggs, 'pending', ctx(['b']))), ['c', 'a', 'b']);
});

test('zone sort groups by area with its county, no-zone eggs last', () => {
  const eggs = [
    egg('x', { area: ['Vice-Dale County', 'Vice City', 'Downtown'] }),
    egg('nowhere'),
    egg('y', { area: ['Mariana County', 'Key Lento'] }),
    egg('z', { area: ['Vice-Dale County', 'Vice City'] }),
  ];
  const sorted = sortEggs(eggs, 'zone', ctx());
  const groups = groupEggs(sorted, 'zone');
  assert.deepEqual(
    groups.map((g) => [g.kind, g.kind === 'zone' ? g.area : null, ids(g.eggs)]),
    [
      ['zone', 'Key Lento', ['y']],
      ['zone', 'Vice City', ['x', 'z']],
      ['nozone', null, ['nowhere']],
    ],
  );
});

test('date groups are days near the newest date, months further back, unknown last', () => {
  const eggs = sortEggs(
    [
      egg('a', { discoveredAt: noon('2026-11-25') }),
      egg('b', { discoveredAt: noon('2026-11-25') }),
      egg('c', { discoveredAt: noon('2026-11-19') }),
      egg('d', { discoveredAt: noon('2026-08-28') }),
      egg('e', { discoveredAt: noon('2026-08-23') }),
      egg('f'),
    ],
    'discovered',
    ctx(),
  );
  const groups = groupEggs(eggs, 'discovered');
  assert.deepEqual(
    groups.map((g) => [g.kind, ids(g.eggs)]),
    [
      ['day', ['a', 'b']],
      ['day', ['c']],
      ['month', ['d', 'e']],
      ['unknown', ['f']],
    ],
  );
});

test('the default and alphabetical sorts have no groups', () => {
  assert.equal(groupEggs([egg('a')], 'pending').length, 1);
  assert.equal(groupEggs([egg('a')], 'pending')[0].kind, 'all');
  assert.equal(groupEggs([egg('a')], 'title')[0].kind, 'all');
});

test('toggles: new, exact pin, no requirements, confirmed only, in view', () => {
  const bounds = { west: -0.7, south: 0.3, east: -0.6, north: 0.45 };
  const inside = egg('inside', { location: { lat: 0.4, lng: -0.65, precision: 'exact', radius: 0 }, firstSeenAt: 20 });
  // A big zone around the view counts; one that only clips its edge doesn't.
  const areaAround = egg('area', { location: { lat: 0.5, lng: -0.65, precision: 'area', radius: 0.2 } });
  const areaClipping = egg('clip', { location: { lat: 0.5, lng: -0.65, precision: 'area', radius: 0.08 } });
  const outside = egg('outside', {
    location: { lat: 0.9, lng: -0.2, precision: 'area', radius: 0.01 },
    status: 'unconfirmed',
    requirements: [{ kind: 'time', text: { es: 'noche', en: 'night' } }],
    firstSeenAt: 5,
  });
  const opts = (toggles: string[]) => ({ toggles: new Set(toggles) as never, newSince: 10, bounds });

  assert.equal(passesToggles(inside, opts(['new'])), true);
  assert.equal(passesToggles(outside, opts(['new'])), false);
  assert.equal(passesToggles(inside, opts(['exact'])), true);
  assert.equal(passesToggles(areaAround, opts(['exact'])), false);
  assert.equal(passesToggles(outside, opts(['noReqs'])), false);
  assert.equal(passesToggles(outside, opts(['confirmed'])), false);
  assert.equal(passesToggles(inside, opts(['inView'])), true);
  assert.equal(passesToggles(areaAround, opts(['inView'])), true);
  assert.equal(passesToggles(areaClipping, opts(['inView'])), false);
  assert.equal(passesToggles(outside, opts(['inView'])), false);
  assert.equal(passesToggles(egg('nowhere'), opts(['inView'])), false);
  // No baseline yet (first visit): nothing counts as new.
  assert.equal(passesToggles(inside, { ...opts(['new']), newSince: null }), false);
});

test('inBounds: a point inside, or a zone centred in view or covering the view centre', () => {
  const box = { west: 0, south: 0, east: 1, north: 1 };
  assert.equal(inBounds({ lat: 0.5, lng: 0.5, precision: 'exact', radius: 0 }, box), true);
  assert.equal(inBounds({ lat: 1.1, lng: 0.5, precision: 'exact', radius: 0 }, box), false);
  assert.equal(inBounds({ lat: 0.9, lng: 0.9, precision: 'area', radius: 0.05 }, box), true);
  assert.equal(inBounds({ lat: 1.2, lng: 0.5, precision: 'area', radius: 0.8 }, box), true);
  assert.equal(inBounds({ lat: 1.2, lng: 0.5, precision: 'area', radius: 0.3 }, box), false);
});
