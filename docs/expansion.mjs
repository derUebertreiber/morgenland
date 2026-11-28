// Expansion state is additive: the original campaign remains the home base.
import { buildings, resources } from './content.mjs';
import { tr } from './i18n.mjs';
export const sites = {
  mine: {
    name: 'Bergbausiedlung',
    desc: 'Erz und Kupfer werden doppelt so schnell gefördert. Die Minen brauchen Nahrung aus deiner Heimat.',
    buildings: [
      'collector',
      'scavenger',
      'solar',
      'woodcamp',
      'quarry',
      'ironmine',
      'coppermine',
      'smelter',
      'steelmill',
      'workshop',
    ],
    bonus: ['ore', 'copper'],
    export: 'metal',
    import: 'food',
    importGoal: 500,
    exportGoal: 600,
  },
  river: {
    name: 'Flusstal',
    desc: 'Wasser und Nahrung entstehen doppelt so schnell. Bauteile für den Ausbau kommen aus deiner Heimat.',
    buildings: [
      'collector',
      'scavenger',
      'solar',
      'nursery',
      'greenhouse',
      'woodcamp',
      'forester',
      'shredder',
      'composter',
      'field',
      'seedhouse',
    ],
    bonus: ['water', 'food'],
    export: 'food',
    import: 'parts',
    importGoal: 200,
    exportGoal: 1000,
  },
};
export const freightResources = Object.keys(resources).filter(
  (k) => !['energy', 'knowledge'].includes(k),
);
export const foundingCost = {
  steel: 1200,
  parts: 1000,
  food: 1000,
  scrap: 800,
  wood: 500,
  stone: 500,
  water: 500,
  seed: 100,
};
export const settlementCost = { steel: 600, parts: 400 };
export const routeCost = { steel: 100, parts: 100 };
export const freshNetwork = () => ({ version: 1, bases: {}, routes: [], nextRoute: 1 });
export const networkOpen = (s) => s.stage >= 14;
export const cargoCapacity = (b) => [100, 250, 500][b.transport];
export const depotCapacity = (b) => 2000 * 2 ** b.storage;
export const transportCost = (b) => ({
  steel: 300 * (b.transport + 1),
  parts: 200 * (b.transport + 1),
});
export const depotCost = (b) => ({ wood: 200 * (b.storage + 1), steel: 200 * (b.storage + 1) });
export function localState(s, id) {
  const b = s.network.bases[id];
  return {
    ...b,
    site: id,
    stage: s.stage,
    tech: s.tech,
    stores: {},
    legacyCapacity: 0,
    pins: [],
    elapsed: 0,
  };
}
export function siteAllows(site, id) {
  return !!sites[site]?.buildings.includes(id);
}
export function networkCanPay(s, cost) {
  return Object.entries(cost).every(([k, n]) => Number.isFinite(n) && n >= 0 && s.r[k] >= n);
}
function debit(s, cost) {
  if (!networkCanPay(s, cost)) return false;
  for (const [k, n] of Object.entries(cost)) s.r[k] -= n;
  return true;
}
export function canFound(s, id) {
  const bases = Object.values(s.network.bases);
  return (
    networkOpen(s) &&
    !!sites[id] &&
    !s.network.bases[id] &&
    (!bases.length || bases.some((b) => b.settled))
  );
}
function newRoute(s, base, direction, resource) {
  return {
    id: s.network.nextRoute++,
    base,
    direction,
    resource,
    reserve: direction === 'out' ? 500 : 200,
    target: direction === 'out' ? 500 : Math.min(1000000000, Math.ceil(s.r[resource]) + 2000),
    enabled: true,
    cargo: 0,
    remaining: 0,
    delivered: 0,
  };
}
export function foundBase(s, id) {
  if (!canFound(s, id) || !debit(s, foundingCost)) return false;
  const r = Object.fromEntries(Object.keys(resources).map((k) => [k, 0]));
  Object.assign(r, { scrap: 500, wood: 300, stone: 500, water: 300, food: 200, seed: 100 });
  s.network.bases[id] = {
    r,
    b: { collector: 2, scavenger: 2, solar: 4 },
    paused: [],
    storage: 0,
    transport: 0,
    settled: false,
    imports: 0,
    exports: 0,
  };
  s.network.routes.push(
    newRoute(s, id, 'out', sites[id].import),
    newRoute(s, id, 'back', sites[id].export),
  );
  return true;
}
export function settlementReady(s, id) {
  const b = s.network.bases[id],
    site = sites[id];
  return (
    !!b &&
    !b.settled &&
    b.imports >= site.importGoal &&
    b.exports >= site.exportGoal &&
    networkCanPay(s, settlementCost)
  );
}
export function networkAction(s, action, id, building, act) {
  const b = s.network.bases[id];
  if (!networkOpen(s) || !b) return false;
  if (action === 'settle' && settlementReady(s, id) && debit(s, settlementCost)) {
    b.settled = true;
    return true;
  }
  if (action === 'transport' && b.transport < 2 && debit(s, transportCost(b))) {
    b.transport++;
    return true;
  }
  if (action === 'depot' && b.storage < 8 && debit(s, depotCost(b))) {
    b.storage++;
    return true;
  }
  if (['build', 'toggle'].includes(action) && siteAllows(id, building)) {
    const local = localState(s, id);
    const ok = act(local, action, building);
    b.paused = local.paused;
    return ok;
  }
  return false;
}
export function configureRoute(s, input) {
  if (
    !networkOpen(s) ||
    !s.network.bases[input.base] ||
    !['out', 'back'].includes(input.direction) ||
    !freightResources.includes(input.resource) ||
    ![input.reserve, input.target].every((n) => Number.isInteger(n) && n >= 0 && n <= 1000000000) ||
    input.target < 1
  )
    return false;
  const route = input.id
    ? s.network.routes.find((r) => r.id === input.id && r.base === input.base)
    : null;
  if (input.id && (!route || route.cargo > 0)) return false;
  if (
    !route &&
    (s.network.routes.filter((r) => r.base === input.base).length >= 8 || !debit(s, routeCost))
  )
    return false;
  const result = route || newRoute(s, input.base, input.direction, input.resource);
  Object.assign(result, {
    direction: input.direction,
    resource: input.resource,
    reserve: input.reserve,
    target: input.target,
  });
  if (!route) s.network.routes.push(result);
  return true;
}
function projectSpace(s, route) {
  const base = s.network.bases[route.base],
    site = sites[route.base];
  return route.direction === 'back' && route.resource === site.export && !base.settled
    ? Math.max(0, site.exportGoal - base.exports)
    : 0;
}
export function routeStatus(s, route, homeCapacity) {
  const base = s.network.bases[route.base];
  const source = route.direction === 'out' ? s : base,
    destination = route.direction === 'out' ? base : s;
  const cap = route.direction === 'out' ? depotCapacity(base) : homeCapacity(s, route.resource);
  if (route.cargo > 0)
    return route.remaining > 0
      ? tr('Unterwegs · noch {0} s', Math.ceil(route.remaining))
      : tr('Wartet auf freien Lagerplatz');
  if (!route.enabled) return tr('Pausiert');
  if (destination.r[route.resource] >= Math.min(route.target, cap) && !projectSpace(s, route))
    return tr('Zielbestand erreicht');
  if (source.r[route.resource] <= route.reserve) return tr('Wartet auf Überschuss');
  return tr('Bereit zur Abfahrt');
}
export function tickNetwork(s, dt, tickLocal, homeCapacity) {
  if (!networkOpen(s)) return;
  for (const id of Object.keys(s.network.bases)) tickLocal(localState(s, id), dt);
  for (const route of s.network.routes) {
    const base = s.network.bases[route.base],
      k = route.resource;
    const source = route.direction === 'out' ? s : base,
      destination = route.direction === 'out' ? base : s;
    const cap = route.direction === 'out' ? depotCapacity(base) : homeCapacity(s, k);
    if (route.cargo > 0) {
      route.remaining = Math.max(0, route.remaining - dt);
      if (route.remaining > 0) continue;
      const reserved = Math.min(route.cargo, projectSpace(s, route));
      const stored = Math.min(route.cargo - reserved, Math.max(0, cap - destination.r[k]));
      const delivered = reserved + stored;
      destination.r[k] += stored;
      route.cargo -= delivered;
      route.delivered += delivered;
      if (route.direction === 'out' && k === sites[route.base].import) base.imports += delivered;
      if (route.direction === 'back' && k === sites[route.base].export) base.exports += delivered;
      continue;
    }
    if (!route.enabled) continue;
    // Count freight already heading to this destination towards its target.
    const incoming = s.network.routes
      .filter(
        (r) =>
          r.resource === k &&
          r.direction === route.direction &&
          (route.direction === 'back' || r.base === route.base),
      )
      .reduce((n, r) => n + r.cargo, 0);
    const amount = Math.max(
      0,
      Math.min(
        cargoCapacity(base),
        source.r[k] - route.reserve,
        Math.max(0, Math.min(route.target, cap) - destination.r[k]) +
          projectSpace(s, route) -
          incoming,
      ),
    );
    if (amount <= 0) continue;
    source.r[k] -= amount;
    route.cargo = amount;
    route.remaining = 60;
  }
}
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const finite = (v, max = Number.MAX_SAFE_INTEGER) => Number.isFinite(v) && v >= 0 && v <= max;
export function parseNetwork(raw, stage) {
  if (raw === undefined) return freshNetwork();
  const fail = () => {
    throw Error(tr('Ungültiges Versorgungsnetz'));
  };
  if (
    !raw ||
    raw.version !== 1 ||
    !raw.bases ||
    typeof raw.bases !== 'object' ||
    Array.isArray(raw.bases) ||
    !Array.isArray(raw.routes) ||
    raw.routes.length > 16 ||
    !integer(raw.nextRoute, 1, 1000000)
  )
    fail();
  const result = freshNetwork();
  for (const [id, b] of Object.entries(raw.bases)) {
    if (
      !sites[id] ||
      stage < 14 ||
      !b ||
      !b.r ||
      !b.b ||
      !Array.isArray(b.paused) ||
      !integer(b.storage, 0, 8) ||
      !integer(b.transport, 0, 2) ||
      typeof b.settled !== 'boolean' ||
      !finite(b.imports) ||
      !finite(b.exports)
    )
      fail();
    const copy = {
      r: {},
      b: {},
      paused: [],
      storage: b.storage,
      transport: b.transport,
      settled: b.settled,
      imports: b.imports,
      exports: b.exports,
    };
    for (const k of Object.keys(resources)) {
      if (!finite(b.r[k], depotCapacity(b))) fail();
      copy.r[k] = b.r[k];
    }
    for (const [key, n] of Object.entries(b.b)) {
      if (!siteAllows(id, key) || !buildings.some((x) => x.id === key) || !integer(n, 0, 500))
        fail();
      copy.b[key] = n;
    }
    if (b.paused.some((key) => !copy.b[key])) fail();
    copy.paused = [...new Set(b.paused)];
    result.bases[id] = copy;
  }
  for (const r of raw.routes) {
    if (
      !r ||
      !result.bases[r.base] ||
      !integer(r.id, 1, 999999) ||
      result.routes.some((x) => x.id === r.id) ||
      result.routes.filter((x) => x.base === r.base).length >= 8 ||
      !['out', 'back'].includes(r.direction) ||
      !freightResources.includes(r.resource) ||
      !integer(r.reserve, 0, 1000000000) ||
      !integer(r.target, 1, 1000000000) ||
      typeof r.enabled !== 'boolean' ||
      !finite(r.cargo, cargoCapacity(result.bases[r.base])) ||
      !finite(r.remaining, 60) ||
      !finite(r.delivered) ||
      (!r.cargo && r.remaining)
    )
      fail();
    result.routes.push(
      Object.fromEntries(
        [
          'id',
          'base',
          'direction',
          'resource',
          'reserve',
          'target',
          'enabled',
          'cargo',
          'remaining',
          'delivered',
        ].map((k) => [k, r[k]]),
      ),
    );
  }
  if (raw.nextRoute <= Math.max(0, ...result.routes.map((r) => r.id))) fail();
  result.nextRoute = raw.nextRoute;
  return result;
}
