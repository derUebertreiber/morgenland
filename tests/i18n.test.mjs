import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { english } from '../docs/translations.mjs';
import { tr, getLanguage, getLocale, resolveLanguage, setLanguage } from '../docs/i18n.mjs';
import {
  resources,
  buildings,
  research,
  projects,
  regions,
  groups,
  fresh,
  advance,
  parseSave,
  productionReport,
} from '../docs/engine.mjs';
import { tutorialSteps, nextStep, buildingStatus, supplyStep } from '../docs/guidance.mjs';
import { formatNumber, formatDecimal, formatCompact, formatDuration } from '../docs/format.mjs';

test('Saved language wins, regional preferences resolve, unsupported browsers use English', () => {
  assert.equal(resolveLanguage('de', ['en-GB']), 'de');
  assert.equal(resolveLanguage('en', ['de-DE']), 'en');
  assert.equal(resolveLanguage(null, ['de-AT']), 'de');
  assert.equal(resolveLanguage('unknown', ['fr-FR', 'en-US']), 'en');
  assert.equal(resolveLanguage(null, ['fr-FR', 'de-CH']), 'de');
  assert.equal(resolveLanguage(null, ['ja-JP']), 'en');
  assert.equal(resolveLanguage(null), 'en');
  setLanguage('de');
  assert.equal(setLanguage('fr'), false);
  assert.equal(getLanguage(), 'de');
});

test('Every English message preserves its placeholders and interpolation is literal', () => {
  const tokens = (text) => [...text.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort();
  for (const [source, translation] of Object.entries(english)) {
    assert.ok(translation.trim(), source);
    assert.deepEqual(tokens(source), tokens(translation), source);
  }
  setLanguage('en');
  assert.equal(tr('Baue {0}', '$& {1}'), 'Build $& {1}');
  assert.equal(tr('Unknown message {0}', 'value'), 'Unknown message value');
  setLanguage('de');
});

test('All content fields have English translations and retain identity across switches', () => {
  setLanguage('de');
  const objects = [...Object.values(resources), ...buildings, ...research, ...projects, ...regions];
  const originals = objects.map((item) =>
    Object.fromEntries(
      ['name', 'short', 'desc', 'unlocks', 'reward']
        .filter((key) => item[key])
        .map((key) => [key, item[key]]),
    ),
  );
  for (const source of [...originals.flatMap(Object.values), ...Object.values(groups)])
    assert.ok(Object.hasOwn(english, source), source);
  setLanguage('en');
  objects.forEach((item, index) => {
    for (const [field, source] of Object.entries(originals[index]))
      assert.equal(item[field], english[source]);
  });
  assert.equal(resources.water.name, 'Water');
  assert.equal(buildings[0].name, 'Dew Collector');
  assert.equal(buildings[0].id, 'collector');
  setLanguage('de');
  assert.equal(buildings[0], objects[Object.keys(resources).length]);
  assert.equal(buildings[0].name, 'Taukollektor');
});

test('Language changes preserve saves, migration and simulation outcomes', () => {
  const state = fresh(1000);
  state.b = { collector: 5, scavenger: 2, greenhouse: 1, solar: 2 };
  state.tech = ['power', 'ecology'];
  state.r.water = 50;
  state.r.energy = 40;
  state.paused = ['scavenger'];
  const before = JSON.stringify(state);
  setLanguage('de');
  const parsedGerman = parseSave(before);
  setLanguage('en');
  tutorialSteps(state);
  nextStep(state);
  productionReport(state);
  assert.equal(JSON.stringify(state), before);
  assert.deepEqual(parseSave(before), parsedGerman);
  const en = structuredClone(state),
    de = structuredClone(state);
  advance(en, 120);
  setLanguage('de');
  advance(de, 120);
  assert.deepEqual(en, de);
});

test('Guidance uses translated names, status messages and tutorial copy', () => {
  const state = fresh();
  setLanguage('en');
  assert.equal(nextStep(state).title, 'Build your first Dew Collector');
  assert.equal(nextStep(state).label, 'View Dew Collector');
  assert.equal(tutorialSteps(state)[0].label, 'Go to Dew Collector');
  assert.match(tutorialSteps(state)[0].text, /0\.5 per second/);
  state.b.collector = 1;
  state.paused = ['collector'];
  assert.equal(supplyStep(state, 'water', productionReport(state)).title, 'Resume Dew Collector');
  state.b.greenhouse = 1;
  const status = buildingStatus(
    state,
    buildings.find((b) => b.id === 'greenhouse'),
    { status: { greenhouse: { reason: 'input', resource: 'energy', efficiency: 0 } } },
  );
  assert.equal(status.text, 'Missing Energy · 0%');
  setLanguage('de');
  assert.equal(tutorialSteps(state)[0].label, 'Zum Taukollektor');
});

test('Number and duration formatting follows the current language', () => {
  setLanguage('de');
  assert.equal(getLocale(), 'de-DE');
  assert.equal(formatNumber(1234), '1.234');
  assert.equal(formatDecimal(0.35), '0,35');
  assert.equal(formatCompact(1500000), '1,5 Mio.');
  assert.equal(formatDuration(5400), '1,5 Std.');
  setLanguage('en');
  assert.equal(formatNumber(1234), '1,234');
  assert.equal(formatDecimal(0.35), '0.35');
  assert.equal(formatCompact(1500000), '1.5M');
  assert.equal(formatDuration(5400), '1.5 hr');
  setLanguage('de');
});

test('Every literal message requested by the UI exists in the catalog', async () => {
  for (const file of [
    'app',
    'guidance',
    'world',
    'format',
    'engine',
    'expansion',
    'expansion-view',
  ]) {
    const source = await readFile(new URL(`../docs/${file}.mjs`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/\btr\(\s*(['"])(.*?)\1/g))
      assert.ok(Object.hasOwn(english, match[2]), `${file}: ${match[2]}`);
  }
});

test('Static page labels and accessible descriptions are covered by the catalog', async () => {
  const html = (await readFile(new URL('../docs/index.html', import.meta.url), 'utf8')).replace(
    /<script\b[^>]*>[\s\S]*?<\/script>/g,
    '',
  );
  const unchanged = new Set(['morgenland', 'Deutsch', 'English', '⌘ K', 'Sprache / Language']);
  const texts = [
    ...[...html.matchAll(/>([^<>]+)</g)].map((match) => match[1]),
    ...[...html.matchAll(/(?:aria-label|placeholder|title|content)="([^"]+)"/g)].map(
      (match) => match[1],
    ),
  ];
  for (const text of texts) {
    const message = text.replace(/\s+/g, ' ').trim();
    if (
      !/[A-Za-zÄÖÜäöüß]/.test(message) ||
      unchanged.has(message) ||
      /^Morgenland \d/.test(message) ||
      message.startsWith('width=') ||
      message.startsWith('#')
    )
      continue;
    assert.ok(Object.hasOwn(english, message), message);
  }
});
