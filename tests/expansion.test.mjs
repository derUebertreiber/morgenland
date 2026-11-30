import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fresh,
  capacity,
  parseSave,
  advance,
  act,
  research,
  productionReport,
  OFFLINE_LIMIT,
} from '../docs/engine.mjs';
import {
  sites,
  foundBase,
  foundingCost,
  canFound,
  networkAction,
  configureRoute,
  localState,
  depotCapacity,
  routeStatus,
  settlementReady,
} from '../docs/expansion.mjs';
import { networkView } from '../docs/expansion-view.mjs';
import { setLanguage } from '../docs/i18n.mjs';
import { english } from '../docs/translations.mjs';
function endgame() {
  const s = fresh(1000);
  s.stage = 14;
  s.storage = 8;
  s.tech = research.map((t) => t.id);
  for (const k in s.r) s.r[k] = capacity(s, k) / 2;
  return s;
}
test('Historical campaign saves keep all progress; expansion is additive and input is untouched', () => {
  for (const stage of [0, 5, 14]) {
    const old = endgame();
    delete old.network;
    old.stage = stage;
    for (const k in old.r) old.r[k] = Math.min(old.r[k], capacity(old, k));
    old.b = { collector: 7, solar: 12, greenhouse: 5 };
    old.paused = ['greenhouse'];
    old.pins = ['alloys', 'food'];
    old.fraction = 0.25;
    old.log = [{ stage: 0, at: 45 }];
    old.elapsed = 54321;
    const raw = JSON.stringify(old),
      migrated = parseSave(raw, 2000);
    for (const key of [
      'r',
      'b',
      'tech',
      'stage',
      'storage',
      'legacyCapacity',
      'paused',
      'elapsed',
      'fraction',
      'pins',
      'log',
      'savedAt',
    ])
      assert.deepEqual(migrated[key], old[key], key);
    assert.deepEqual(migrated.network.bases, {});
    assert.deepEqual(migrated.network.routes, []);
    assert.equal(JSON.stringify(old), raw);
  }
});
test('Founding is gated and atomic, starts a separate economy and unlocks no second base early', () => {
  const s = fresh();
  assert.equal(foundBase(s, 'mine'), false);
  s.stage = 14;
  assert.equal(foundBase(s, 'mine'), false);
  assert.deepEqual(s.network.bases, {});
  const rich = endgame(),
    before = structuredClone(rich);
  assert.equal(foundBase(rich, 'mine'), true);
  for (const k in rich.r) assert.equal(rich.r[k], before.r[k] - (foundingCost[k] || 0));
  assert.deepEqual(rich.b, before.b);
  assert.deepEqual(rich.tech, before.tech);
  assert.notEqual(rich.r, rich.network.bases.mine.r);
  assert.equal(foundBase(rich, 'mine'), false);
  assert.equal(canFound(rich, 'river'), false);
  assert.equal(foundBase(rich, 'river'), false);
  assert.equal(networkAction(rich, 'build', 'mine', 'greenhouse', act), false);
  assert.equal(networkAction(rich, 'build', 'mine', 'ironmine', act), true);
});
test('Transport removes freight at departure and preserves it when paused or storage fills', () => {
  const s = endgame();
  foundBase(s, 'mine');
  const b = s.network.bases.mine,
    r = s.network.routes[0];
  const total = s.r.food + b.r.food;
  advance(s, 1);
  assert.equal(r.cargo, 100);
  assert.equal(r.remaining, 60);
  assert.equal(s.r.food + b.r.food + r.cargo, total);
  assert.equal(configureRoute(s, { ...r, resource: 'water' }), false);
  r.enabled = false;
  b.r.food = depotCapacity(b);
  advance(s, 60);
  assert.equal(r.cargo, 100);
  assert.equal(r.remaining, 0);
  assert.equal(routeStatus(s, r, capacity), 'Wartet auf freien Lagerplatz');
  b.r.food -= 30;
  advance(s, 1);
  assert.equal(r.cargo, 70);
  assert.equal(b.imports, 30);
  b.r.food -= 100;
  advance(s, 1);
  assert.equal(r.cargo, 0);
  assert.equal(b.imports, 100);
  const stock = s.r.food;
  advance(s, 120);
  assert.equal(s.r.food, stock);
  assert.equal(configureRoute(s, { ...r, resource: 'water', target: 500, reserve: 500 }), true);
});
test('Reserves, target stocks and concurrent freight prevent overshipping or negative stock', () => {
  const s = endgame();
  foundBase(s, 'mine');
  const b = s.network.bases.mine;
  s.r.food = 550;
  b.r.food = 480;
  assert.equal(
    configureRoute(s, {
      base: 'mine',
      direction: 'out',
      resource: 'food',
      reserve: 500,
      target: 500,
    }),
    true,
  );
  advance(s, 1);
  assert.equal(s.r.food, 530);
  assert.equal(
    s.network.routes.reduce((n, r) => n + (r.resource === 'food' ? r.cargo : 0), 0),
    20,
  );
  advance(s, 61);
  assert.equal(b.r.food, 500);
  assert.equal(s.r.food, 530);
  s.network.routes[0].target = 600;
  advance(s, 1);
  assert.equal(s.r.food, 500);
});
test('New routes validate resources and values and upgrades are bounded', () => {
  const s = endgame();
  foundBase(s, 'river');
  for (const change of [
    { resource: 'energy' },
    { resource: 'knowledge' },
    { reserve: -1 },
    { target: 0 },
    { target: NaN },
    { direction: 'wrong' },
    { base: 'missing' },
  ])
    assert.equal(
      configureRoute(s, {
        base: 'river',
        direction: 'out',
        resource: 'scrap',
        reserve: 500,
        target: 500,
        ...change,
      }),
      false,
    );
  for (let i = 0; i < 6; i++)
    assert.equal(
      configureRoute(s, {
        base: 'river',
        direction: 'out',
        resource: 'wood',
        reserve: 100,
        target: 1000,
      }),
      true,
    );
  assert.equal(
    configureRoute(s, {
      base: 'river',
      direction: 'out',
      resource: 'wood',
      reserve: 100,
      target: 1000,
    }),
    false,
  );
  assert.equal(networkAction(s, 'transport', 'river'), true);
  assert.equal(networkAction(s, 'transport', 'river'), true);
  assert.equal(networkAction(s, 'transport', 'river'), false);
});
test('Both sites can be built and restored using their starting kit, production and freight', () => {
  for (const first of ['mine', 'river']) {
    const s = endgame();
    assert.equal(foundBase(s, first), true);
    const builds =
      first === 'mine' ? ['ironmine', 'smelter'] : ['greenhouse', 'greenhouse', 'greenhouse'];
    for (const id of builds) assert.equal(networkAction(s, 'build', first, id, act), true, id);
    advance(s, 7200);
    assert.equal(settlementReady(s, first), true, first);
    assert.equal(networkAction(s, 'settle', first), true);
    assert.equal(networkAction(s, 'settle', first), false);
    const second = first === 'mine' ? 'river' : 'mine';
    assert.equal(foundBase(s, second), true);
    assert.equal(Object.keys(s.network.bases).length, 2);
  }
});
test('Offline and online networks, save/reload in transit and fractional time are equivalent', () => {
  const a = endgame();
  foundBase(a, 'mine');
  networkAction(a, 'build', 'mine', 'ironmine', act);
  networkAction(a, 'build', 'mine', 'smelter', act);
  advance(a, 10.5);
  const b = parseSave(JSON.stringify(a), 1000),
    c = structuredClone(a);
  advance(a, 600);
  for (let i = 0; i < 1200; i++) advance(b, 0.5);
  advance(c, 600);
  assert.deepEqual(a.network, b.network);
  assert.deepEqual(a.network, c.network);
  assert.deepEqual(a.r, b.r);
  const raw = JSON.stringify(a);
  productionReport(a);
  assert.equal(JSON.stringify(a), raw);
  const start = a.elapsed;
  advance(a, 999999);
  assert.equal(a.elapsed - start, OFFLINE_LIMIT);
});
test('Malformed expansion data is rejected instead of silently losing bases or cargo', () => {
  const s = endgame();
  foundBase(s, 'mine');
  advance(s, 1);
  for (const mutate of [
    (x) => (x.network.version = 9),
    (x) => (x.network.bases.mine.r.food = -1),
    (x) => (x.network.routes[0].cargo = Infinity),
    (x) => (x.network.routes[0].resource = 'energy'),
    (x) => (x.network.routes[0].remaining = 61),
    (x) => (x.network.routes[0].reserve = -1),
    (x) => (x.network.bases.mine.b.greenhouse = 1),
    (x) => (x.network.nextRoute = 1),
    (x) => (x.stage = 13),
    (x) => x.network.routes.push({ ...x.network.routes[0] }),
  ]) {
    const bad = structuredClone(s);
    mutate(bad);
    assert.throws(() => parseSave(bad));
  }
});
test('Expansion text, choices and populated views render in both languages', () => {
  for (const site of Object.values(sites))
    for (const key of ['name', 'desc']) assert.ok(english[site[key]]);
  const s = endgame();
  for (const language of ['de', 'en']) {
    setLanguage(language);
    assert.ok(networkView(s, null).includes(language === 'de' ? 'Basis gründen' : 'Found base'));
  }
  foundBase(s, 'mine');
  for (const language of ['de', 'en']) {
    setLanguage(language);
    const html = networkView(s, 'mine');
    assert.ok(html.includes(language === 'de' ? 'Betriebe vor Ort' : 'Local production'));
    assert.ok(!html.includes('undefined'));
  }
  setLanguage('de');
});

test('Project return freight is reserved even with a full home warehouse, then normal storage applies', () => {
  const s = endgame();
  foundBase(s, 'mine');
  const base = s.network.bases.mine;
  s.r.metal = capacity(s, 'metal');
  base.r.metal = 1000;
  advance(s, 400);
  assert.equal(base.exports, 600);
  assert.equal(s.r.metal, capacity(s, 'metal'));
  assert.equal(base.r.metal, 400);
  assert.equal(s.network.routes[1].cargo, 0);
  // Once the project has enough material, a full home warehouse stops further departures.
  advance(s, 120);
  assert.equal(base.r.metal, 400);
});

test('Browser release maps every module dependency to the same version', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8');
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  for (const name of ['app', ...Object.keys(map).map((k) => k.slice(2, -4))]) {
    const source = await readFile(new URL(`../docs/${name}.mjs`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/from ['"](.+?\.mjs)['"]/g))
      assert.equal(map[match[1]], match[1] + '?v=0.6.2');
  }
});

test('Outpost resource categories use local producers, stock and actions without changing saves', () => {
  const s = endgame();
  foundBase(s, 'mine');
  s.network.bases.mine.settled = true;
  foundBase(s, 'river');
  s.network.bases.mine.r.wood = 731;
  s.network.bases.river.r.wood = 1263;
  const before = JSON.stringify(s);
  for (const language of ['de', 'en']) {
    setLanguage(language);
    for (const id of ['mine', 'river']) {
      const html = networkView(s, id, { [id]: { mode: 'resources', resource: 'wood' } });
      const primary = html.split('<div id="base-production-content">')[1].split('<details')[0];
      const expected = id === 'mine' ? ['woodcamp'] : ['woodcamp', 'forester'];
      assert.deepEqual(
        [...primary.matchAll(/data-local-building="([^"]+)"/g)].map((m) => m[1]),
        expected,
      );
      for (const key of expected)
        assert.match(
          primary,
          new RegExp(`data-action="build-local" data-id="${id}"[^>]*data-building-id="${key}"`),
        );
      assert.ok(
        primary.includes(id === 'mine' ? '>731<' : language === 'de' ? '>1.263<' : '>1,263<'),
      );
      assert.ok(!html.includes('undefined'));
      const all = networkView(s, id, { [id]: { mode: 'buildings' } });
      assert.deepEqual(
        [...all.matchAll(/data-local-building="([^"]+)"/g)].map((m) => m[1]),
        sites[id].buildings,
      );
    }
  }
  setLanguage('de');
  assert.equal(JSON.stringify(s), before);
});

test('Outpost categories keep required imports at zero stock and explain absent local producers', () => {
  const s = endgame();
  foundBase(s, 'mine');
  s.network.bases.mine.r.biomass = 0;
  const catalog = networkView(s, 'mine');
  assert.match(catalog, /data-action="base-resource" data-id="mine" data-resource="biomass"/);
  const food = networkView(s, 'mine', { mine: { resource: 'food' } });
  assert.ok(food.includes('Dieser Rohstoff wird hier nicht hergestellt.'));
  assert.ok(food.includes('local-consumers-mine-food'));
  assert.match(food, /data-local-building="ironmine"/);
  assert.match(food, /data-local-building="coppermine"/);
  const fallback = networkView(s, 'missing-base', { mine: { resource: 'invalid' } });
  assert.ok(fallback.includes('data-action="base-resource"'));
  assert.ok(!fallback.includes('undefined'));
});
