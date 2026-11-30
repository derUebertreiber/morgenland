import { tr } from './i18n.mjs';
import {
  resources,
  buildings,
  groups,
  costs,
  capacity,
  productionReport,
  multiplier,
} from './engine.mjs';
import {
  formatNumber as number,
  formatCompact as compact,
  formatDecimal as decimal,
  formatSigned as signed,
} from './format.mjs';
import { icon } from './icons.mjs';
import {
  sites,
  freightResources,
  foundingCost,
  settlementCost,
  routeCost,
  localState,
  canFound,
  networkOpen,
  networkCanPay,
  cargoCapacity,
  depotCapacity,
  transportCost,
  depotCost,
  settlementReady,
  routeStatus,
} from './expansion.mjs';
const costList = (s, cost) =>
  `<div class="cost-list">${Object.entries(cost)
    .map(
      ([k, n]) =>
        `<span class="cost-chip ${s.r[k] < n ? 'missing' : ''}">${icon(k)} ${compact(n)} ${resources[k].name}</span>`,
    )
    .join('')}</div>`;
const button = (action, id, text, enabled = true, extra = '') =>
  `<button class="buy-button" data-action="${action}" data-id="${id}" ${extra} ${enabled ? '' : 'disabled'}>${text}</button>`;
export function networkView(s, selection, production = {}) {
  if (!networkOpen(s))
    return `<section class="empty"><h2>${tr('Eine Welt wächst weiter')}</h2><p>${tr('Schließe „Das Archiv der Zukunft“ ab. Danach kannst du weitere Basen gründen und Rohstoffe zwischen ihnen transportieren.')}</p><button class="primary" data-view="world">${tr('Zur Welt')}</button></section>`;
  const founded = Object.keys(s.network.bases);
  const selected = founded.includes(selection) ? selection : founded[0];
  const choice = Object.entries(sites)
    .filter(([id]) => !s.network.bases[id])
    .map(
      ([id, site]) =>
        `<article class="site-choice"><div><h3>${tr(site.name)}</h3><p>${tr(site.desc)}</p>${costList(s, foundingCost)}<p class="muted">${tr('Kosten aus der Heimat. Enthält Startvorräte, zwei Taukollektoren, zwei Sammelposten, vier Solardächer und zwei Lieferrouten.')}</p></div><div>${button('found-base', id, tr('Basis gründen'), canFound(s, id) && networkCanPay(s, foundingCost))}${!canFound(s, id) ? `<p>${tr('Schließe zuerst den Wiederaufbau deines ersten Außenpostens ab.')}</p>` : ''}</div></article>`,
    )
    .join('');
  const nav = `<div class="base-tabs" role="group" aria-label="${tr('Basis wählen')}">${founded.map((id) => `<button data-action="select-base" data-id="${id}" aria-pressed="${id === selected}" class="${id === selected ? 'selected' : ''}">${tr(sites[id].name)}${s.network.bases[id].settled ? ' · ' + tr('Aufgebaut') : ''}</button>`).join('')}</div>`;
  return `<details class="network-intro disclosure-section" data-disclosure="network-intro"><summary>${tr('Über das Versorgungsnetz')}</summary><p>${tr('Deine Heimat versorgt neue Siedlungen. Jeder Standort hat eigene Vorräte und Betriebe; deine Forschung gilt überall.')}</p><p class="muted">${tr('Die Ressourcenleiste zeigt weiterhin die Heimat. Außenposten laufen gleichzeitig weiter, auch offline.')}</p></details>${founded.length ? nav + baseView(s, selected, production[selected]) : `<h2>${tr('Wohin führt die erste Expedition?')}</h2><p>${tr('Wähle einen Standort. Sein Wiederaufbau öffnet die zweite Basis.')}</p>`}${choice ? `<section class="new-sites"><h2>${tr(founded.length ? 'Weitere Basis' : 'Standorte')}</h2>${choice}</section>` : ''}`;
}
function baseView(s, id, selection = {}) {
  const base = s.network.bases[id],
    site = sites[id],
    local = localState(s, id),
    report = productionReport(local);
  const routes = s.network.routes.filter((r) => r.base === id);
  const inventory = Object.keys(resources).filter(
    (k) =>
      base.r[k] ||
      sites[id].buildings.some((key) => {
        const b = buildings.find((x) => x.id === key);
        return b.out[k] || b.input[k] || b.cost[k];
      }) ||
      routes.some((r) => r.resource === k),
  );
  return `<h2 class="base-title">${tr(site.name)}</h2><div class="base-section-links"><button class="primary" data-action="base-section" data-id="production">${tr('Betriebe vor Ort')}</button><button class="quiet" data-action="base-section" data-id="routes">${tr('Automatische Lieferungen')}</button></div>${base.settled ? '' : `<p class="base-guidance">${tr(id === 'mine' ? 'Starte mit einer Eisenmine und einer Schmelzhütte. Die beiden Lieferrouten sind bereits eingerichtet.' : 'Starte mit drei Gewächshäusern. Die beiden Lieferrouten sind bereits eingerichtet.')}</p>`}${baseProductionView(s, id, local, report, inventory, selection)}<details class="base-overview disclosure-section" data-disclosure="stock-${id}"><summary>${tr('Alle lokalen Vorräte')}</summary><div class="section-title"><h2>${tr(site.name)}</h2><span>${tr('Eigenes Lager · {0} je Rohstoff', number(depotCapacity(base)))}</span></div><p>${tr(site.desc)}</p><div class="network-line" aria-hidden="true"><strong>${tr('Heimat')}</strong><div class="route-track">${routes
    .filter((r) => r.cargo > 0)
    .map(
      (r) =>
        `<i style="left:${r.direction === 'out' ? ((60 - r.remaining) / 60) * 100 : (r.remaining / 60) * 100}%"></i>`,
    )
    .join(
      '',
    )}</div><strong>${tr(site.name)}</strong></div><div class="base-stock">${inventory.map((k) => `<div><span>${icon(k)} ${resources[k].name}</span><strong>${compact(base.r[k])}<small> / ${compact(depotCapacity(base))}</small></strong><span class="${report.net[k] < 0 ? 'negative' : ''}">${decimal(report.net[k])}/s</span></div>`).join('')}</div><p class="muted">${tr('Raten zeigen die lokale Produktion. Fracht wird bei Ankunft eingelagert.')}</p></details>
  <section class="network-project"><div><h2>${tr('Ein neuer Ort zum Bleiben')}</h2><p>${base.settled ? tr('Die Siedlung lebt. Du kannst die zweite Basis gründen und beide weiter ausbauen.') : tr('Liefere Versorgung aus der Heimat und bringe die Erzeugnisse der neuen Basis zurück. Danach kannst du den Wiederaufbau abschließen.')}</p><p>${tr('Aus der Heimat angekommen: {0} / {1} {2}', number(Math.min(base.imports, site.importGoal)), number(site.importGoal), resources[site.import].name)}</p><p>${tr('Für den Wiederaufbau zurückgebracht: {0} / {1} {2}', number(Math.min(base.exports, site.exportGoal)), number(site.exportGoal), resources[site.export].name)}</p>${base.settled ? '' : `<p class="muted">${tr('Rücklieferungen werden bis zum Projektziel für den Wiederaufbau reserviert. Weitere Fracht landet im Heimatlager.')}</p>` + costList(s, settlementCost)}</div>${button('settle-base', id, tr(base.settled ? 'Aufgebaut' : 'Wiederaufbau abschließen'), settlementReady(s, id))}</section>
  <section><div class="section-title"><h2 id="network-routes" tabindex="-1">${tr('Automatische Lieferungen')}</h2><span>${tr('{0} Einheiten je Fahrt · 60 s', cargoCapacity(base))}</span></div><p>${tr('Mindestvorrat bleibt am Start. Zielbestand begrenzt neue Abfahrten. Bereits beladene Transporte kommen auch bei Pause an; bei vollem Lager warten sie ohne Verlust.')}</p>${routes.map((r) => routeView(s, r)).join('')}<details class="disclosure-section" data-disclosure="new-route-${id}"><summary>${tr('Lieferroute hinzufügen')} <span>${routes.length}/8</span></summary><p>${tr('Ein Transporter je Route. Neue Routen werden aus der Heimat bezahlt.')}</p>${costList(s, routeCost)}${routeForm(s, id)}</details></section>
  <section class="network-upgrades"><div><h3>${tr('Transport ausbauen')}</h3><p>${tr('Mehr Laderaum für alle Routen dieser Basis.')}</p>${base.transport < 2 ? costList(s, transportCost(base)) : ''}${button('upgrade-transport', id, base.transport < 2 ? tr('Auf {0} Einheiten erweitern', [250, 500][base.transport]) : tr('Voll ausgebaut'), base.transport < 2 && networkCanPay(s, transportCost(base)))}</div><div><h3 id="network-upgrades" tabindex="-1">${tr('Außenposten-Lager')}</h3><p>${tr('Ausbaukosten aus der Heimat. Kapazität für alle lokalen Vorräte verdoppeln.')}</p>${base.storage < 8 ? costList(s, depotCost(base)) : ''}${button('upgrade-depot', id, tr('Lager verdoppeln'), base.storage < 8 && networkCanPay(s, depotCost(base)))}</div></section>
  `;
}

function localBuilding(s, id, local, report, key) {
  const base = s.network.bases[id];

  const b = buildings.find((x) => x.id === key),
    owned = base.b[key] || 0,
    cost = costs(local, b),
    status = report.status[key];
  const input = {
    ...b.input,
    ...(id === 'mine' && ['ironmine', 'coppermine'].includes(key) ? { food: 0.2 } : {}),
  };
  return `<article class="building" data-local-building="${key}"><div class="building-main"><div class="building-heading"><h3>${b.name}</h3><span>${tr('{0} gebaut', owned)}</span></div><p class="base-flow">${Object.entries(
    input,
  )
    .map(([k, n]) => `${decimal(n)} ${resources[k].name}`)
    .join(' + ')}${Object.keys(input).length ? ' → ' : ''}${Object.entries(b.out)
    .map(([k, n]) => `${decimal(n * multiplier(local, b))} ${resources[k].name}`)
    .join(
      ' + ',
    )} /s</p><p>${!owned ? tr('Noch nicht gebaut') : base.paused.includes(key) ? tr('Pausiert') : status?.reason === 'full' ? tr('Lager voll') : status?.reason === 'input' ? tr('Nachschub fehlt:') + ' ' + resources[status.resource].name : tr('In Betrieb')}</p>${owned ? button('pause-local', id, tr(base.paused.includes(key) ? 'Fortsetzen' : 'Pause'), true, `data-building-id="${key}"`) : ''}</div><div class="buy-area"><div class="build-cost"><span class="production-label">${tr('Einmalige Baukosten · {0} Gebäude', 1)}</span>${costList(local, cost)}</div>${button('build-local', id, tr('1 bauen'), owned < 500 && (!b.tech || s.tech.includes(b.tech)) && networkCanPay(local, cost), `data-building-id="${key}"`)}</div></article>`;
}
function baseProductionView(s, id, local, report, inventory, selection) {
  const base = s.network.bases[id];
  const allowed = sites[id].buildings.map((key) => buildings.find((b) => b.id === key));
  const mode = selection.mode === 'buildings' ? 'buildings' : 'resources';
  const resource = inventory.includes(selection.resource) ? selection.resource : null;
  const renderBuildings = (list) =>
    list.map((b) => localBuilding(s, id, local, report, b.id)).join('');
  const options = Object.entries(groups)
    .map(([group, name]) => {
      const keys = inventory.filter((k) => resources[k].group === group);
      return keys.length
        ? `<optgroup label="${name}">${keys.map((k) => `<option value="${k}" ${k === resource ? 'selected' : ''}>${resources[k].name}</option>`).join('')}</optgroup>`
        : '';
    })
    .join('');
  const modes = `<div class="production-modes" role="group" aria-label="${tr('Produktionsansicht')}"><button data-action="base-production-mode" data-id="${id}" data-mode="resources" aria-pressed="${mode === 'resources'}">${tr('Nach Rohstoff')}</button><button data-action="base-production-mode" data-id="${id}" data-mode="buildings" aria-pressed="${mode === 'buildings'}">${tr('Alle Gebäude')}</button></div>`;
  let content;
  if (mode === 'buildings')
    content = `<div class="building-list">${renderBuildings(allowed)}</div>`;
  else if (!resource)
    content = Object.entries(groups)
      .map(([group, name]) => {
        const keys = inventory.filter((k) => resources[k].group === group);
        if (!keys.length) return '';
        return `<section class="resource-category"><h3>${name}</h3><div class="resource-directory">${keys
          .map((k) => {
            const count = allowed.filter((b) => b.out[k]).length;
            return `<button class="resource-category-row" data-action="base-resource" data-id="${id}" data-resource="${k}">${icon(k)}<span class="category-description"><strong>${resources[k].name}</strong><small>${count ? (count === 1 ? tr('1 Betrieb verfügbar') : tr('{0} Betriebe verfügbar', count)) : tr(freightResources.includes(k) ? 'Über Lieferungen verfügbar' : 'Vor Ort nicht verfügbar')}</small></span><span class="category-stock"><strong>${compact(base.r[k])}</strong><small class="${report.net[k] < 0 ? 'negative' : ''}">${signed(report.net[k])}/s</small></span>${icon('chevron')}</button>`;
          })
          .join('')}</div></section>`;
      })
      .join('');
  else {
    const producers = allowed.filter((b) => b.out[resource]);
    const consumers = allowed.filter(
      (b) =>
        b.input[resource] ||
        (id === 'mine' && resource === 'food' && ['ironmine', 'coppermine'].includes(b.id)),
    );
    content = `<section class="resource-summary"><h3>${resources[resource].name}</h3><div class="stock-total">${icon(resource)}<strong>${number(base.r[resource])}</strong><span>${tr('von {0} im Lager', number(depotCapacity(base)))}</span></div><div class="resource-quick-balance"><span>${tr('Erzeugung')} <strong>+${decimal(report.generation[resource] || 0)}/s</strong></span><span>${tr('Bilanz')} <strong class="${report.net[resource] < 0 ? 'negative' : ''}">${signed(report.net[resource])}/s</strong></span></div></section><div class="building-list">${producers.length ? renderBuildings(producers) : `<p>${tr(freightResources.includes(resource) ? 'Dieser Rohstoff wird hier nicht hergestellt. Liefere ihn aus der Heimat.' : 'Vor Ort nicht verfügbar')}</p><button class="quiet" data-action="base-section" data-id="routes">${tr('Automatische Lieferungen')}</button>`}</div>${consumers.length ? `<details class="disclosure-section" data-disclosure="local-consumers-${id}-${resource}"><summary>${tr('Wird hier verbraucht')} <span>${consumers.length}</span></summary><div class="building-list">${renderBuildings(consumers)}</div></details>` : ''}<button class="quiet" data-action="base-section" data-id="upgrades">${tr('Außenposten-Lager')}</button>`;
  }
  return `<section class="base-production" data-base="${id}"><h2 id="network-production" tabindex="-1">${tr('Betriebe vor Ort')} <span class="base-context">${tr(sites[id].name)}</span></h2><p>${tr('Baukosten aus dem Lager dieser Basis.')}</p><div class="production-navigation">${modes}${mode === 'resources' && resource ? `<label class="resource-picker">${tr('Rohstoff wechseln')}<select id="base-resource-picker" data-base="${id}" aria-label="${tr('Rohstoff wechseln')}">${options}</select></label>` : ''}</div><div id="base-production-content">${content}</div></section>`;
}

function routeView(s, r) {
  return `<article class="freight-route"><div class="section-title"><h3>${r.direction === 'out' ? tr('Heimat') + ' → ' + tr(sites[r.base].name) : tr(sites[r.base].name) + ' → ' + tr('Heimat')} · ${resources[r.resource].name}</h3>${button('pause-route', String(r.id), tr(r.enabled ? 'Pause' : 'Fortsetzen'))}</div><p class="route-state">${routeStatus(s, r, capacity)}${r.cargo ? ' · ' + tr('{0} Einheiten geladen', decimal(r.cargo)) : ''}</p><p class="muted">${tr('Mindestvorrat {0} · Zielbestand {1} · Geliefert {2}', number(r.reserve), number(r.target), number(r.delivered))}</p><details data-disclosure="route-${r.id}"><summary>${tr('Route einstellen')}</summary>${r.cargo ? `<p>${tr('Nach der Ankunft bearbeitbar. Pausiere die Route, um weitere Abfahrten zu stoppen.')}</p>` : routeForm(s, r.base, r)}</details></article>`;
}
function routeForm(s, id, r) {
  const key = r ? String(r.id) : 'new';
  return `<form class="route-form" data-route-form="${key}" data-base="${id}"><label>${tr('Richtung')}<select name="direction"><option value="out" ${r?.direction === 'back' ? '' : 'selected'}>${tr('Zur Basis')}</option><option value="back" ${r?.direction === 'back' ? 'selected' : ''}>${tr('Zur Heimat')}</option></select></label><label>${tr('Rohstoff')}<select name="resource">${freightResources.map((k) => `<option value="${k}" ${k === (r?.resource || 'scrap') ? 'selected' : ''}>${resources[k].name}</option>`).join('')}</select></label><label>${tr('Mindestvorrat am Start')}<input name="reserve" type="number" min="0" max="1000000000" step="1" required value="${r?.reserve ?? 500}"></label><label>${tr('Zielbestand')}<input name="target" type="number" min="1" max="1000000000" step="1" required value="${r?.target ?? 1000}"></label><button class="primary" type="submit" ${!r && (s.network.routes.filter((x) => x.base === id).length >= 8 || !networkCanPay(s, routeCost)) ? 'disabled' : ''}>${tr(r ? 'Route speichern' : 'Route einrichten')}</button></form>`;
}
