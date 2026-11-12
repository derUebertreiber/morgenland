import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fresh,
  act,
  advance,
  capacity,
  baseCapacity,
  parseSave,
  projects,
  buildings,
  research,
  resources,
  regions,
  costs,
  canPay,
  storageCost,
  productionReport,
  plannedRates,
  regionOpen,
  unlocked,
  researchReady,
  maxAffordable,
  OFFLINE_LIMIT,
  eta,
} from '../docs/engine.mjs';
const funded = () => {
  const s = fresh();
  s.stage = 14;
  s.storage = 15;
  s.tech = research.map((t) => t.id);
  for (const k in s.r) s.r[k] = capacity(s, k);
  return s;
};
test('Content references are valid and every resource has a producer', () => {
  assert.equal(Object.keys(resources).length, 24);
  assert.equal(regions.length, 7);
  assert.equal(projects.length, 14);
  for (const array of [buildings, research])
    assert.equal(new Set(array.map((x) => x.id)).size, array.length);
  for (const b of buildings) {
    assert.ok(regions[b.region]);
    if (b.tech) assert.ok(research.some((t) => t.id === b.tech));
    for (const map of [b.cost, b.out, b.input])
      for (const [k, v] of Object.entries(map)) {
        assert.ok(resources[k], b.id + ' ' + k);
        assert.ok(v > 0);
      }
  }
  for (const t of research) {
    for (const id of t.requires)
      assert.ok(research.findIndex((x) => x.id === id) < research.indexOf(t));
    for (const k in t.cost) assert.ok(resources[k]);
  }
  for (const k in resources)
    assert.ok(
      buildings.some((b) => b.out[k]),
      k,
    );
  for (const p of projects) assert.ok(research.some((t) => t.id === p.requires));
});
test('Batch purchase is atomic, increasing and bounded', () => {
  const s = fresh();
  s.r.scrap = 150;
  const b = buildings[0],
    c = costs(s, b, 5);
  assert.equal(act(s, 'build', b.id, 5), true);
  assert.equal(s.r.scrap, 150 - c.scrap);
  assert.equal(s.b[b.id], 5);
  assert.equal(act(s, 'build', b.id, 10), false);
  assert.equal(s.b[b.id], 5);
  assert.equal(act(s, 'build', b.id, -1), false);
  const before = s.r.scrap,
    n = maxAffordable(s, b);
  assert.equal(act(s, 'build', b.id, 'max'), n > 0);
  assert.ok(s.r.scrap <= before && s.r.scrap >= 0);
});
test('Region and technology gates apply to actions, not only the UI', () => {
  const s = fresh();
  for (const k in s.r) s.r[k] = 150;
  assert.equal(act(s, 'build', 'solar'), false);
  assert.equal(act(s, 'build', 'woodcamp'), false);
  assert.equal(act(s, 'research', 'ecology'), false);
  assert.equal(act(s, 'research', 'power'), true);
  assert.equal(act(s, 'research', 'power'), false);
  assert.equal(act(s, 'build', 'solar'), true);
  assert.equal(act(s, 'gather', 'wood'), false);
  s.stage = 1;
  assert.equal(act(s, 'gather', 'wood'), true);
  assert.equal(act(s, 'build', 'woodcamp'), true);
});
test('Shared inputs are allocated fairly and never become negative', () => {
  const s = fresh();
  s.b = { greenhouse: 1, lab: 1 };
  s.r.energy = 0.175;
  s.r.water = 100;
  const r = productionReport(s);
  assert.ok(Math.abs(r.status.greenhouse.efficiency - 0.5) < 1e-8);
  assert.ok(Math.abs(r.status.lab.efficiency - 0.5) < 1e-8);
  advance(s, 1);
  assert.ok(s.r.energy >= 0);
  assert.ok(Math.abs(s.r.food - 0.175) < 1e-8);
});
test('A paused or output-full consumer does not consume materials', () => {
  const s = fresh();
  s.b.greenhouse = 2;
  s.r.water = 50;
  s.r.energy = 50;
  s.r.food = capacity(s, 'food');
  advance(s, 10);
  assert.equal(s.r.water, 50);
  assert.equal(s.r.energy, 50);
  s.r.food = 0;
  act(s, 'toggle', 'greenhouse');
  advance(s, 10);
  assert.equal(s.r.food, 0);
  act(s, 'toggle', 'greenhouse');
  advance(s, 10);
  assert.ok(s.r.food > 6.9);
});
test('Multiple producers respect shared output capacity', () => {
  const s = fresh();
  s.b = { collector: 20, condenser: 20 };
  s.r.water = 149;
  s.r.energy = 150;
  advance(s, 1);
  assert.equal(s.r.water, 150);
  assert.ok(s.r.energy > 149);
});
test('Offline, online and fractional intervals use identical production', () => {
  const a = fresh();
  a.storage = 10;
  a.b = { collector: 3, solar: 6, nursery: 2, greenhouse: 2, lab: 2 };
  const b = structuredClone(a);
  advance(a, 600.5);
  for (let i = 0; i < 1201; i++) advance(b, 0.5);
  assert.deepEqual(a, b);
  const c = fresh();
  advance(c, 999999);
  assert.equal(c.elapsed, OFFLINE_LIMIT);
  advance(c, Infinity);
  assert.equal(c.elapsed, OFFLINE_LIMIT);
});
test('Individual and global storage upgrades remain affordable within capacity', () => {
  const s = fresh();
  for (let i = 0; i < 12; i++) {
    for (const k in s.r) s.r[k] = capacity(s, k);
    assert.ok(Object.entries(storageCost(s)).every(([k, v]) => v <= capacity(s, k)));
    const before = capacity(s, 'water');
    assert.equal(act(s, 'storage'), true);
    assert.ok(capacity(s, 'water') > before);
  }
  for (const k in s.r) s.r[k] = capacity(s, k);
  const before = capacity(s, 'water');
  assert.equal(act(s, 'storage', 'water'), true);
  assert.equal(capacity(s, 'water'), before * 2);
});
test('Migration preserves v1 progress, amounts, buildings and pause state', () => {
  for (const stage of [0, 1, 2, 3]) {
    const old = {
      version: 1,
      r: { water: 333, scrap: 260, energy: 140, seed: 50, food: 100, knowledge: 90 },
      b: { collector: 3, solar: 7, lab: 2 },
      tech: ['power', 'ecology', 'grid'],
      stage,
      storage: 3,
      paused: ['lab'],
      elapsed: 4500,
      savedAt: 10000,
    };
    const s = parseSave(old, 11000);
    assert.equal(s.version, 2);
    assert.equal(s.stage, stage);
    assert.deepEqual(s.b, old.b);
    assert.deepEqual(s.tech, old.tech);
    assert.deepEqual(s.paused, old.paused);
    for (const k in old.r) assert.equal(s.r[k], old.r[k]);
    assert.ok(baseCapacity(s) >= 150 + 3 * 150 + (stage >= 1 ? 100 : 0) + (stage >= 2 ? 150 : 0));
    assert.equal(s.r.ore, 0);
    if (stage === 3) assert.ok(regionOpen(s, 2));
  }
});
test('v2 roundtrip, malformed saves, pins and future dates', () => {
  const s = funded();
  s.b = { collector: 4 };
  s.stores.water = 2;
  s.pins = ['water', 'alloys'];
  s.fraction = 0.5;
  const next = parseSave(JSON.stringify(s));
  assert.equal(next.stores.water, 2);
  assert.deepEqual(next.pins, s.pins);
  assert.deepEqual(next.r, s.r);
  assert.equal(next.fraction, 0.5);
  assert.throws(() => parseSave('{oops'));
  assert.throws(() => parseSave({ ...s, r: { ...s.r, water: -1 } }));
  assert.throws(() => parseSave({ ...s, stage: 15 }));
  assert.throws(() => parseSave({ ...s, storage: NaN }));
  assert.equal(parseSave({ ...s, savedAt: Date.now() + 100000 }, 2000).savedAt, 2000);
});
test('All project and research actions consume their costs once', () => {
  const s = funded();
  s.stage = 0;
  for (let stage = 0; stage < projects.length; stage++) {
    for (const k in s.r) s.r[k] = capacity(s, k);
    const p = projects[stage];
    const before = s.r[Object.keys(p.cost)[0]];
    assert.equal(act(s, 'restore'), true);
    const k = Object.keys(p.cost)[0];
    assert.equal(s.r[k], before - p.cost[k]);
    assert.equal(s.stage, stage + 1);
  }
  assert.equal(act(s, 'restore'), false);
  assert.equal(s.log.length, 14);
});
test('Full-rate balance exposes hidden starvation and ETA identifies storage limits', () => {
  const s = fresh();
  s.b = { solar: 1, lab: 8 };
  assert.ok(plannedRates(s).net.energy < 0);
  assert.equal(eta(s, { water: 200 }).kind, 'storage');
  assert.equal(eta(s, { water: 20 }).kind, 'production');
});
