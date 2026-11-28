import { writeFileSync } from 'node:fs';
import { foundBase, networkAction, settlementReady } from '../docs/expansion.mjs';
import {
  fresh,
  resources,
  buildings,
  research,
  projects,
  capacity,
  costs,
  act,
  advance,
  unlocked,
  researchReady,
  canPay,
  storageCost,
  plannedRates,
} from '../docs/engine.mjs';
import assert from 'node:assert/strict';
const s = fresh(0),
  history = [];
const targets = {
  collector: 8,
  scavenger: 8,
  solar: 18,
  nursery: 5,
  greenhouse: 6,
  lab: 12,
  recycler: 5,
  condenser: 12,
  woodcamp: 6,
  forester: 14,
  shredder: 18,
  composter: 16,
  field: 8,
  seedhouse: 8,
  quarry: 8,
  claypit: 8,
  ironmine: 20,
  coppermine: 12,
  smelter: 16,
  kiln: 8,
  steelmill: 12,
  workshop: 8,
  wiremill: 10,
  waterwheel: 20,
  reedbed: 10,
  biofilter: 8,
  biogas: 16,
  biolab: 14,
  sandworks: 12,
  saltworks: 8,
  desalination: 6,
  glassworks: 12,
  electronics: 10,
  tidal: 16,
  solarfarm: 8,
  foundry: 8,
  assembly: 8,
  hydroponics: 5,
  windpark: 8,
  observatory: 8,
  alloyforge: 12,
  precision: 5,
  researchcenter: 4,
  urbanfarm: 3,
  circularplant: 3,
  chipfab: 4,
};
for (let t = 0; t < 172800 && s.stage < 14; t += 10) {
  // Manual bootstrap is limited to the opening minute; all later inputs are produced.
  if (t < 60)
    for (let j = 0; j < 12; j++) {
      act(s, 'gather', 'scrap');
      act(s, 'gather', 'water');
      act(s, 'gather', 'seed');
    }
  advance(s, 10);
  for (const tech of research) if (researchReady(s, tech)) act(s, 'research', tech.id);
  if (act(s, 'restore')) {
    history.push({ stage: s.stage, minutes: Math.round(t / 60) });
    console.log('Project', s.stage, 'at', Math.round(t / 60), 'min');
  }
  const needs = [
    projects[s.stage]?.cost,
    ...research.filter((r) => researchReady(s, r)).map((r) => r.cost),
    ...buildings
      .filter((b) => unlocked(s, b) && (s.b[b.id] || 0) < targets[b.id])
      .map((b) => costs(s, b)),
  ].filter(Boolean);
  if (needs.some((c) => Object.entries(c).some(([k, v]) => v > capacity(s, k)))) act(s, 'storage');
  // Spend on infrastructure for 7 out of every 10 minutes; reserve the remainder
  // for research/projects to avoid perpetually reinvesting every last resource.
  if (t % 600 < 420) {
    for (const b of buildings)
      if (unlocked(s, b) && (s.b[b.id] || 0) < targets[b.id]) act(s, 'build', b.id);
  }
  if (t % 14400 === 0 && t)
    console.log('Checkpoint', Math.round(t / 3600), 'hours', s.stage, 'tech', s.tech.length);
}
console.log(
  JSON.stringify(
    {
      stage: s.stage,
      hours: s.elapsed / 3600,
      history,
      tech: s.tech,
      b: s.b,
      resources: s.r,
      planned: plannedRates(s).net,
    },
    null,
    2,
  ),
);
assert.equal(
  s.stage,
  14,
  'All projects must be reachable through production without injected funds',
);

// Continue the actual campaign save into the expansion. No resources are injected.
advance(s, 3600);
if (process.env.MORGENLAND_CAMPAIGN_EXPORT) {
  const legacy = structuredClone(s);
  delete legacy.network;
  legacy.savedAt = Date.now();
  writeFileSync(process.env.MORGENLAND_CAMPAIGN_EXPORT, JSON.stringify(legacy, null, 2));
}
// Reserve home steel production for the new settlements through normal pause actions.
for (const b of buildings) if (s.b[b.id] && b.input.steel) act(s, 'toggle', b.id);
advance(s, 3600);
assert.equal(foundBase(s, 'mine'), true);
for (const id of ['ironmine', 'smelter'])
  assert.equal(networkAction(s, 'build', 'mine', id, act), true);
for (let seconds = 0; seconds < 14400 && !settlementReady(s, 'mine'); seconds += 60) advance(s, 60);
assert.equal(
  networkAction(s, 'settle', 'mine'),
  true,
  'First outpost restored with real production',
);
assert.equal(foundBase(s, 'river'), true, 'Second base opens after restoration');
for (let i = 0; i < 3; i++)
  assert.equal(networkAction(s, 'build', 'river', 'greenhouse', act), true);
for (let seconds = 0; seconds < 14400 && !settlementReady(s, 'river'); seconds += 60)
  advance(s, 60);
assert.equal(
  networkAction(s, 'settle', 'river'),
  true,
  'Second outpost restored with real production',
);
console.log(
  'Expansion complete:',
  Object.keys(s.network.bases),
  'at',
  Math.round(s.elapsed / 60),
  'minutes',
);
