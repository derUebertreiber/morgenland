import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fresh,
  productionReport,
  plannedRates,
  buildings,
  capacity,
  parseSave,
  SAVE_KEY,
} from '../docs/engine.mjs';
import {
  nextStep,
  buildingStatus,
  preferredProducer,
  resourceMessage,
  tutorialSteps,
  initialTutorialMode,
  TUTORIAL_KEY,
} from '../docs/guidance.mjs';

function opening() {
  const state = fresh(1000);
  state.b = { collector: 1, scavenger: 1 };
  state.r.water = 80;
  state.r.scrap = 80;
  return state;
}

test('Next steps lead to real buildings, including the solar roof after research', () => {
  assert.deepEqual([nextStep(fresh()).action, nextStep(fresh()).id], ['building', 'collector']);
  const state = opening();
  assert.equal(nextStep(state).id, 'power');
  state.tech.push('power');
  assert.equal(nextStep(state).id, 'solar');
  state.b.solar = 1;
  assert.equal(nextStep(state).id, 'ecology');
  state.tech.push('ecology');
  state.r.seed = 10;
  assert.equal(nextStep(state).action, 'goal');
});

test('Supply advice follows a stopped consumer to its paused upstream producer', () => {
  const state = opening();
  state.stage = 1;
  state.tech = ['power', 'ecology'];
  state.b.solar = 1;
  state.b.greenhouse = 1;
  state.r.water = 200;
  state.r.seed = 70;
  state.r.energy = 0;
  state.paused = ['solar'];
  const next = nextStep(state);
  assert.equal(next.id, 'solar');
  assert.match(next.title, /fortsetzen/);
});

test('An empty bottleneck is never described as a stable supply', () => {
  const state = opening();
  state.b.greenhouse = 1;
  state.paused = ['collector'];
  state.r.water = 0;
  state.r.energy = 100;
  const report = productionReport(state);
  assert.equal(
    buildingStatus(
      state,
      buildings.find((b) => b.id === 'collector'),
      report,
    ).kind,
    'paused',
  );
  assert.equal(
    buildingStatus(
      state,
      buildings.find((b) => b.id === 'greenhouse'),
      report,
    ).resource,
    'water',
  );
  assert.match(resourceMessage(state, 'water', report, plannedRates(state)), /Zu wenig Wasser/);
  state.b = { collector: 1 };
  state.paused = [];
  state.r.water = capacity(state, 'water');
  assert.match(
    resourceMessage(state, 'water', productionReport(state), plannedRates(state)),
    /Lager ist voll/,
  );
});

test('A chain represents an existing working producer before an unused basic alternative', () => {
  const state = opening();
  state.tech = ['power', 'ecology', 'grid'];
  state.b = { condenser: 2 };
  state.r.energy = 100;
  assert.equal(preferredProducer(state, 'water', productionReport(state)).id, 'condenser');
});

test('Tutorial completion follows game achievements, not clicks on the instructions', () => {
  const state = fresh(1000);
  assert.deepEqual(
    tutorialSteps(state).map((step) => step.done),
    [false, false, false, false, false],
  );
  state.b = { collector: 1, scavenger: 1, solar: 1, greenhouse: 1 };
  state.tech = ['power', 'ecology'];
  state.stage = 1;
  state.r.water = 100;
  state.r.energy = 100;
  assert.ok(tutorialSteps(state).every((step) => step.done));
  state.r.water = 0;
  state.paused = ['collector'];
  assert.equal(tutorialSteps(state).at(-1).done, false);
});

test('Tutorial preference is separate and respects returning, skipped and completed players', () => {
  assert.notEqual(TUTORIAL_KEY, SAVE_KEY);
  assert.equal(SAVE_KEY, 'morgenland.save.v2');
  assert.equal(initialTutorialMode(null, false), 'offer');
  assert.equal(initialTutorialMode(null, true), 'skipped');
  assert.equal(initialTutorialMode('offer', true), 'offer');
  for (const mode of ['active', 'skipped', 'completed'])
    assert.equal(initialTutorialMode(mode, true), mode);
  assert.equal(initialTutorialMode('corrupt', true), 'skipped');
});

test('Guidance and tutorial leave all existing save fields unchanged', () => {
  const state = opening();
  state.stage = 3;
  state.storage = 2;
  state.stores.water = 3;
  state.tech = ['power', 'ecology', 'grid'];
  state.b.solar = 4;
  state.paused = ['collector'];
  state.pins = ['water', 'energy'];
  state.log = [{ stage: 0, at: 123 }];
  state.fraction = 0.75;
  const before = structuredClone(state);
  for (let i = 0; i < 20; i++) {
    const report = productionReport(state);
    nextStep(state, report);
    tutorialSteps(state, report);
    resourceMessage(state, 'water', report, plannedRates(state));
    preferredProducer(state, 'water', report);
  }
  assert.deepEqual(state, before);
  assert.deepEqual(parseSave(JSON.stringify(state), 1000), {
    ...before,
    stores: Object.fromEntries(Object.keys(state.r).map((key) => [key, state.stores[key] || 0])),
  });
});
