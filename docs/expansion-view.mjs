import { tr } from './i18n.mjs';
import { resources, buildings, costs, capacity, productionReport, multiplier } from './engine.mjs';
import {
  formatNumber as number,
  formatCompact as compact,
  formatDecimal as decimal,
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
export function networkView(s, selection) {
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
  return `<div class="network-intro"><p>${tr('Deine Heimat versorgt neue Siedlungen. Jeder Standort hat eigene Vorräte und Betriebe; deine Forschung gilt überall.')}</p><p class="muted">${tr('Die Ressourcenleiste zeigt weiterhin die Heimat. Außenposten laufen gleichzeitig weiter, auch offline.')}</p></div>${founded.length ? nav + baseView(s, selected) : `<h2>${tr('Wohin führt die erste Expedition?')}</h2><p>${tr('Wähle einen Standort. Sein Wiederaufbau öffnet die zweite Basis.')}</p>`}${choice ? `<section class="new-sites"><h2>${tr(founded.length ? 'Weitere Basis' : 'Standorte')}</h2>${choice}</section>` : ''}`;
}
function baseView(s, id) {
  const base = s.network.bases[id],
    site = sites[id],
    local = localState(s, id),
    report = productionReport(local);
  const routes = s.network.routes.filter((r) => r.base === id);
  const inventory = Object.keys(resources).filter(
    (k) =>
      base.r[k] ||
      sites[id].buildings.some((b) => buildings.find((x) => x.id === b)?.out[k]) ||
      routes.some((r) => r.resource === k),
  );
  return `<div class="base-section-links"><button class="primary" data-action="base-section" data-id="production">${tr('Betriebe vor Ort')}</button><button class="quiet" data-action="base-section" data-id="routes">${tr('Automatische Lieferungen')}</button></div><p class="base-guidance">${tr(id === 'mine' ? 'Starte mit einer Eisenmine und einer Schmelzhütte. Die beiden Lieferrouten sind bereits eingerichtet.' : 'Starte mit drei Gewächshäusern. Die beiden Lieferrouten sind bereits eingerichtet.')}</p><section class="base-overview"><div class="section-title"><h2>${tr(site.name)}</h2><span>${tr('Eigenes Lager · {0} je Rohstoff', number(depotCapacity(base)))}</span></div><p>${tr(site.desc)}</p><div class="network-line" aria-hidden="true"><strong>${tr('Heimat')}</strong><div class="route-track">${routes
    .filter((r) => r.cargo > 0)
    .map(
      (r) =>
        `<i style="left:${r.direction === 'out' ? ((60 - r.remaining) / 60) * 100 : (r.remaining / 60) * 100}%"></i>`,
    )
    .join(
      '',
    )}</div><strong>${tr(site.name)}</strong></div><div class="base-stock">${inventory.map((k) => `<div><span>${icon(k)} ${resources[k].name}</span><strong>${compact(base.r[k])}<small> / ${compact(depotCapacity(base))}</small></strong><span class="${report.net[k] < 0 ? 'negative' : ''}">${decimal(report.net[k])}/s</span></div>`).join('')}</div><p class="muted">${tr('Raten zeigen die lokale Produktion. Fracht wird bei Ankunft eingelagert.')}</p></section>
  <section class="network-project"><div><h2>${tr('Ein neuer Ort zum Bleiben')}</h2><p>${base.settled ? tr('Die Siedlung lebt. Du kannst die zweite Basis gründen und beide weiter ausbauen.') : tr('Liefere Versorgung aus der Heimat und bringe die Erzeugnisse der neuen Basis zurück. Danach kannst du den Wiederaufbau abschließen.')}</p><p>${tr('Aus der Heimat angekommen: {0} / {1} {2}', number(Math.min(base.imports, site.importGoal)), number(site.importGoal), resources[site.import].name)}</p><p>${tr('Für den Wiederaufbau zurückgebracht: {0} / {1} {2}', number(Math.min(base.exports, site.exportGoal)), number(site.exportGoal), resources[site.export].name)}</p>${base.settled ? '' : `<p class="muted">${tr('Rücklieferungen werden bis zum Projektziel für den Wiederaufbau reserviert. Weitere Fracht landet im Heimatlager.')}</p>` + costList(s, settlementCost)}</div>${button('settle-base', id, tr(base.settled ? 'Aufgebaut' : 'Wiederaufbau abschließen'), settlementReady(s, id))}</section>
  <section><div class="section-title"><h2 id="network-routes" tabindex="-1">${tr('Automatische Lieferungen')}</h2><span>${tr('{0} Einheiten je Fahrt · 60 s', cargoCapacity(base))}</span></div><p>${tr('Mindestvorrat bleibt am Start. Zielbestand begrenzt neue Abfahrten. Bereits beladene Transporte kommen auch bei Pause an; bei vollem Lager warten sie ohne Verlust.')}</p>${routes.map((r) => routeView(s, r)).join('')}<details class="disclosure-section" data-disclosure="new-route-${id}"><summary>${tr('Lieferroute hinzufügen')} <span>${routes.length}/8</span></summary><p>${tr('Ein Transporter je Route. Neue Routen werden aus der Heimat bezahlt.')}</p>${costList(s, routeCost)}${routeForm(s, id)}</details></section>
  <section class="network-upgrades"><div><h3>${tr('Transport ausbauen')}</h3><p>${tr('Mehr Laderaum für alle Routen dieser Basis.')}</p>${base.transport < 2 ? costList(s, transportCost(base)) : ''}${button('upgrade-transport', id, base.transport < 2 ? tr('Auf {0} Einheiten erweitern', [250, 500][base.transport]) : tr('Voll ausgebaut'), base.transport < 2 && networkCanPay(s, transportCost(base)))}</div><div><h3>${tr('Außenposten-Lager')}</h3><p>${tr('Ausbaukosten aus der Heimat. Kapazität für alle lokalen Vorräte verdoppeln.')}</p>${base.storage < 8 ? costList(s, depotCost(base)) : ''}${button('upgrade-depot', id, tr('Lager verdoppeln'), base.storage < 8 && networkCanPay(s, depotCost(base)))}</div></section>
  <section><h2 id="network-production" tabindex="-1">${tr('Betriebe vor Ort')}</h2><p>${tr('Baukosten werden aus dem Lager dieser Basis bezahlt. Fehlende Baustoffe kannst du mit einer neuen Route aus der Heimat liefern.')}</p><div class="building-list">${site.buildings
    .map((key) => {
      const b = buildings.find((x) => x.id === key),
        owned = base.b[key] || 0,
        cost = costs(local, b),
        status = report.status[key];
      const input = {
        ...b.input,
        ...(id === 'mine' && ['ironmine', 'coppermine'].includes(key) ? { food: 0.2 } : {}),
      };
      return `<article class="building"><div class="building-main"><div class="building-heading"><h3>${b.name}</h3><span>${tr('{0} gebaut', owned)}</span></div><p class="base-flow">${Object.entries(
        input,
      )
        .map(([k, n]) => `${decimal(n)} ${resources[k].name}`)
        .join(' + ')}${Object.keys(input).length ? ' → ' : ''}${Object.entries(b.out)
        .map(([k, n]) => `${decimal(n * multiplier(local, b))} ${resources[k].name}`)
        .join(
          ' + ',
        )} /s</p><p>${!owned ? tr('Noch nicht gebaut') : base.paused.includes(key) ? tr('Pausiert') : status?.reason === 'full' ? tr('Lager voll') : status?.reason === 'input' ? tr('Nachschub fehlt:') + ' ' + resources[status.resource].name : tr('In Betrieb')}</p>${owned ? button('pause-local', id, tr(base.paused.includes(key) ? 'Fortsetzen' : 'Pause'), true, `data-building-id="${key}"`) : ''}</div><div class="building-purchase">${costList(local, cost)}${button('build-local', id, tr('1 bauen'), owned < 500 && (!b.tech || s.tech.includes(b.tech)) && networkCanPay(local, cost), `data-building-id="${key}"`)}</div></article>`;
    })
    .join('')}</div></section>`;
}
function routeView(s, r) {
  return `<article class="freight-route"><div class="section-title"><h3>${r.direction === 'out' ? tr('Heimat') + ' → ' + tr(sites[r.base].name) : tr(sites[r.base].name) + ' → ' + tr('Heimat')} · ${resources[r.resource].name}</h3>${button('pause-route', String(r.id), tr(r.enabled ? 'Pause' : 'Fortsetzen'))}</div><p class="route-state">${routeStatus(s, r, capacity)}${r.cargo ? ' · ' + tr('{0} Einheiten geladen', decimal(r.cargo)) : ''}</p><p class="muted">${tr('Mindestvorrat {0} · Zielbestand {1} · Geliefert {2}', number(r.reserve), number(r.target), number(r.delivered))}</p><details data-disclosure="route-${r.id}"><summary>${tr('Route einstellen')}</summary>${r.cargo ? `<p>${tr('Nach der Ankunft bearbeitbar. Pausiere die Route, um weitere Abfahrten zu stoppen.')}</p>` : routeForm(s, r.base, r)}</details></article>`;
}
function routeForm(s, id, r) {
  const key = r ? String(r.id) : 'new';
  return `<form class="route-form" data-route-form="${key}" data-base="${id}"><label>${tr('Richtung')}<select name="direction"><option value="out" ${r?.direction === 'back' ? '' : 'selected'}>${tr('Zur Basis')}</option><option value="back" ${r?.direction === 'back' ? 'selected' : ''}>${tr('Zur Heimat')}</option></select></label><label>${tr('Rohstoff')}<select name="resource">${freightResources.map((k) => `<option value="${k}" ${k === (r?.resource || 'scrap') ? 'selected' : ''}>${resources[k].name}</option>`).join('')}</select></label><label>${tr('Mindestvorrat am Start')}<input name="reserve" type="number" min="0" max="1000000000" step="1" required value="${r?.reserve ?? 500}"></label><label>${tr('Zielbestand')}<input name="target" type="number" min="1" max="1000000000" step="1" required value="${r?.target ?? 1000}"></label><button class="primary" type="submit" ${!r && (s.network.routes.filter((x) => x.base === id).length >= 8 || !networkCanPay(s, routeCost)) ? 'disabled' : ''}>${tr(r ? 'Route speichern' : 'Route einrichten')}</button></form>`;
}
