import { freshNetwork, parseNetwork, tickNetwork, sites, depotCapacity } from './expansion.mjs';
import { tr } from './i18n.mjs';
import { resources, buildings, research, projects, regions } from './content.mjs';
export { resources, buildings, research, projects, regions, groups } from './content.mjs';
export const SAVE_KEY = 'morgenland.save.v2',
  LEGACY_KEY = 'morgenland.save.v1',
  OFFLINE_LIMIT = 28800;
const keys = Object.keys(resources),
  buildingById = Object.fromEntries(buildings.map((b) => [b.id, b]));
const production = buildings.map((b) => ({
  ...b,
  outputs: Object.entries(b.out),
  inputs: Object.entries(b.input),
}));
export function fresh(now = Date.now()) {
  return {
    version: 2,
    network: freshNetwork(),
    r: Object.fromEntries(keys.map((k) => [k, 0])),
    b: {},
    tech: [],
    stage: 0,
    storage: 0,
    stores: {},
    legacyCapacity: 0,
    paused: [],
    elapsed: 0,
    fraction: 0,
    savedAt: now,
    pins: ['water', 'scrap', 'energy', 'food'],
    log: [],
  };
}
export function regionOpen(s, index) {
  return !!regions[index] && s.stage >= regions[index].stage;
}
export function unlocked(s, item) {
  return regionOpen(s, item.region ?? 0) && (!item.tech || s.tech.includes(item.tech));
}
export function visibleResources(s) {
  return keys.filter(
    (k) => unlocked(s, resources[k]) || s.r[k] > 0 || buildings.some((b) => s.b[b.id] && b.out[k]),
  );
}
export function baseCapacity(s) {
  if (s.site) return depotCapacity(s);
  return Math.floor(
    (150 +
      (s.stage >= 1 ? 100 : 0) +
      (s.stage >= 2 ? 150 : 0) +
      Math.max(0, s.stage - 2) * 125 +
      s.legacyCapacity) *
      1.7 ** s.storage,
  );
}
export function capacity(s, k) {
  return Math.floor(baseCapacity(s) * 2 ** (k ? s.stores[k] || 0 : 0));
}
export function storageCost(s, k) {
  const cap = k ? capacity(s, k) : baseCapacity(s);
  if (k) {
    const c = { [k]: Math.ceil(cap * 0.7) };
    c.scrap = (c.scrap || 0) + Math.ceil(Math.min(baseCapacity(s) * 0.2, cap * 0.15));
    return c;
  }
  return { scrap: Math.ceil(cap * 0.6), water: Math.ceil(cap * 0.35) };
}
export function multiplier(s, b) {
  const siteBonus =
    s.site && Object.keys(b.out).some((k) => sites[s.site].bonus.includes(k)) ? 2 : 1;
  return (
    siteBonus *
    research.reduce(
      (m, t) =>
        s.tech.includes(t.id) && t.bonus && (t.bonus.group === 'all' || t.bonus.group === b.group)
          ? m * t.bonus.factor
          : m,
      1,
    )
  );
}
export function costs(s, b, count = 1) {
  const result = {};
  for (let i = 0; i < count; i++)
    for (const [k, v] of Object.entries(b.cost))
      result[k] = (result[k] || 0) + Math.ceil(v * 1.16 ** ((s.b[b.id] || 0) + i));
  return result;
}
export function canPay(s, c) {
  return Object.entries(c).every(
    ([k, v]) => Number.isFinite(v) && v >= 0 && (s.r[k] ?? -1) + 1e-8 >= v,
  );
}
export function maxAffordable(s, b, limit = 100) {
  let n = 0;
  while (n < limit && (s.b[b.id] || 0) + n < 500 && canPay(s, costs(s, b, n + 1))) n++;
  return n;
}
function pay(s, c) {
  if (!canPay(s, c)) return false;
  for (const [k, v] of Object.entries(c)) s.r[k] = Math.max(0, s.r[k] - v);
  return true;
}
export function researchReady(s, t) {
  return (
    !s.tech.includes(t.id) &&
    regionOpen(s, t.region) &&
    t.requires.every((id) => s.tech.includes(id))
  );
}
export function act(s, type, id, count = 1) {
  if (
    type === 'gather' &&
    ['water', 'scrap', 'seed', 'wood'].includes(id) &&
    unlocked(s, resources[id])
  ) {
    s.r[id] = Math.min(capacity(s, id), s.r[id] + (id === 'seed' ? 1 : 3));
    return true;
  }
  if (type === 'build') {
    const b = buildingById[id];
    if (!b || !unlocked(s, b)) return false;
    const n = count === 'max' ? maxAffordable(s, b) : Number(count);
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > 100 ||
      (s.b[id] || 0) + n > 500 ||
      !pay(s, costs(s, b, n))
    )
      return false;
    s.b[id] = (s.b[id] || 0) + n;
    return true;
  }
  if (type === 'research') {
    const t = research.find((t) => t.id === id);
    if (!t || !researchReady(s, t) || !pay(s, t.cost)) return false;
    s.tech.push(id);
    return true;
  }
  if (type === 'restore') {
    const p = projects[s.stage];
    if (!p || !s.tech.includes(p.requires) || !pay(s, p.cost)) return false;
    s.log.push({ stage: s.stage, at: s.elapsed });
    s.stage++;
    return true;
  }
  if (type === 'storage') {
    if (id && (!resources[id] || !unlocked(s, resources[id]))) return false;
    if ((id ? s.stores[id] || 0 : s.storage) >= 30 || !pay(s, storageCost(s, id))) return false;
    if (id) s.stores[id] = (s.stores[id] || 0) + 1;
    else s.storage++;
    return true;
  }
  if (type === 'toggle' && s.b[id]) {
    s.paused = s.paused.includes(id) ? s.paused.filter((x) => x !== id) : [...s.paused, id];
    return true;
  }
  if (type === 'pin' && resources[id]) {
    s.pins = s.pins.includes(id) ? s.pins.filter((k) => k !== id) : [...s.pins.slice(-5), id];
    return true;
  }
  return false;
}
// Consumers share inputs proportionally. Outputs arrive together at tick end.
function tickLocal(s, seconds = 1, inspect = false) {
  const dt = Math.min(1, Math.max(0, seconds)),
    caps = Object.fromEntries(keys.map((k) => [k, capacity(s, k)]));
  const active = production
    .filter((b) => s.b[b.id] && !s.paused.includes(b.id))
    .map((b) =>
      s.site === 'mine' && ['ironmine', 'coppermine'].includes(b.id)
        ? { ...b, inputs: [...b.inputs, ['food', 0.2]] }
        : b,
    );
  const outputDemand = {},
    inputDemand = {},
    status = {};
  const jobs = active.map((b) => {
    const factor = multiplier(s, b),
      work = (s.b[b.id] || 0) * dt;
    for (const [k, v] of b.outputs) outputDemand[k] = (outputDemand[k] || 0) + v * factor * work;
    return { b, factor, work, planned: work };
  });
  for (const j of jobs) {
    for (const [k] of j.b.outputs)
      j.work = Math.min(
        j.work,
        (j.planned * Math.max(0, caps[k] - s.r[k])) / (outputDemand[k] || 1),
      );
    j.work = Math.min(j.work, j.planned);
    for (const [k, v] of j.b.inputs) inputDemand[k] = (inputDemand[k] || 0) + v * j.work;
  }
  const consumption = {},
    generation = {};
  for (const j of jobs) {
    const before = j.work;
    let bottleneck = null;
    for (const [k] of j.b.inputs) {
      const ratio = Math.min(1, s.r[k] / (inputDemand[k] || 1));
      if (before * ratio < j.work) {
        j.work = before * ratio;
        bottleneck = k;
      }
    }
    for (const [k, v] of j.b.inputs) consumption[k] = (consumption[k] || 0) + v * j.work;
    for (const [k, v] of j.b.outputs) generation[k] = (generation[k] || 0) + v * j.work * j.factor;
    if (inspect)
      status[j.b.id] = {
        efficiency: j.planned ? j.work / j.planned : 0,
        reason: before < 1e-8 ? 'full' : bottleneck ? 'input' : 'running',
        resource: bottleneck,
      };
  }
  for (const k of keys)
    s.r[k] = Math.max(0, Math.min(caps[k], s.r[k] + (generation[k] || 0) - (consumption[k] || 0)));
  s.elapsed += dt;
  return inspect ? { status, generation, consumption } : undefined;
}
export function tick(s, seconds = 1, inspect = false) {
  const report = tickLocal(s, seconds, inspect);
  if (!s.site) tickNetwork(s, Math.min(1, Math.max(0, seconds)), tickLocal, capacity);
  return report;
}
export function advance(s, seconds, limit = OFFLINE_LIMIT) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  const total = Math.min(limit, seconds) + (s.fraction || 0),
    steps = Math.floor(total);
  s.fraction = total - steps;
  for (let i = 0; i < steps; i++) tick(s);
  return steps;
}
export function productionReport(s) {
  const copy = structuredClone(s),
    report = tick(copy, 1, true);
  return { ...report, net: Object.fromEntries(keys.map((k) => [k, copy.r[k] - s.r[k]])) };
}
export function rates(s) {
  return productionReport(s).net;
}
export function plannedRates(s) {
  const output = Object.fromEntries(keys.map((k) => [k, 0])),
    input = { ...output };
  for (const b of buildings) {
    if (!s.b[b.id] || s.paused.includes(b.id)) continue;
    for (const [k, v] of Object.entries(b.out)) output[k] += v * s.b[b.id] * multiplier(s, b);
    for (const [k, v] of Object.entries(b.input)) input[k] += v * s.b[b.id];
  }
  return { output, input, net: Object.fromEntries(keys.map((k) => [k, output[k] - input[k]])) };
}
export function eta(s, c) {
  let seconds = 0;
  const rate = productionReport(s).net;
  for (const [k, v] of Object.entries(c)) {
    if (v > capacity(s, k)) return { kind: 'storage', resource: k };
    if (s.r[k] >= v) continue;
    if (rate[k] <= 0) return { kind: 'production', resource: k };
    seconds = Math.max(seconds, (v - s.r[k]) / rate[k]);
  }
  return { kind: seconds ? 'time' : 'ready', seconds };
}
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function parseSave(raw, now = Date.now()) {
  const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (
    !v ||
    ![1, 2].includes(v.version) ||
    !v.r ||
    typeof v.r !== 'object' ||
    !v.b ||
    typeof v.b !== 'object' ||
    !Array.isArray(v.tech) ||
    !integer(v.stage, 0, v.version === 1 ? 3 : projects.length) ||
    !integer(v.storage, 0, v.version === 1 ? 100 : 30) ||
    !Number.isFinite(v.savedAt) ||
    !Number.isFinite(v.elapsed) ||
    v.elapsed < 0
  )
    throw Error(tr('Ungültiger Spielstand'));
  const s = fresh(now);
  s.stage = v.stage;
  s.elapsed = v.elapsed;
  s.savedAt = Math.max(0, Math.min(now, v.savedAt));
  if (v.version === 1) {
    s.legacyCapacity = v.storage * 150;
    s.storage = 0;
  } else {
    s.storage = v.storage;
    if (!Number.isFinite(v.legacyCapacity) || v.legacyCapacity < 0 || v.legacyCapacity > 15000)
      throw Error(tr('Ungültige Lagerkapazität'));
    s.legacyCapacity = v.legacyCapacity;
    for (const k of keys) {
      const level = v.stores?.[k] ?? 0;
      if (!integer(level, 0, 30)) throw Error(tr('Ungültige Lagerstufe'));
      s.stores[k] = level;
    }
    s.fraction = Number.isFinite(v.fraction) ? Math.min(0.999, Math.max(0, v.fraction)) : 0;
  }
  for (const k of keys) {
    const n = v.r[k] ?? (v.version === 1 ? 0 : NaN);
    if (!Number.isFinite(n) || n < 0) throw Error(tr('Ungültiger Vorrat'));
    s.r[k] = Math.min(capacity(s, k), n);
  }
  for (const b of buildings) {
    const n = v.b[b.id] ?? 0;
    if (!integer(n, 0, 10000)) throw Error(tr('Ungültiges Gebäude'));
    if (n) s.b[b.id] = n;
  }
  s.tech = research.filter((t) => v.tech.includes(t.id)).map((t) => t.id);
  s.paused = Array.isArray(v.paused) ? v.paused.filter((id) => buildingById[id] && s.b[id]) : [];
  s.pins = Array.isArray(v.pins)
    ? [...new Set(v.pins.filter((k) => resources[k]))].slice(0, 6)
    : s.pins;
  s.log = Array.isArray(v.log)
    ? v.log
        .filter(
          (e) => integer(e.stage, 0, projects.length - 1) && Number.isFinite(e.at) && e.at >= 0,
        )
        .slice(-14)
    : [];
  s.network = parseNetwork(v.network, s.stage);
  return s;
}
