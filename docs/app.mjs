import {
  formatNumber,
  formatCompact,
  formatDecimal,
  formatSigned,
  formatDuration,
} from './format.mjs';
import {
  resources,
  buildings,
  research,
  projects,
  regions,
  groups,
  SAVE_KEY,
  LEGACY_KEY,
  OFFLINE_LIMIT,
  fresh,
  capacity,
  baseCapacity,
  costs,
  storageCost,
  canPay,
  act,
  advance,
  productionReport,
  plannedRates,
  parseSave,
  regionOpen,
  unlocked,
  visibleResources,
  researchReady,
  maxAffordable,
  multiplier,
  eta,
} from './engine.mjs';
import { mapSVG } from './world.mjs';
import { icon } from './icons.mjs';
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
let state = fresh(),
  view = 'overview',
  selectedResource = 'water',
  quantity = 1,
  researchFilter = 'next',
  toastTimer,
  last = Date.now(),
  report,
  planned,
  saveBlocked = false,
  lastSavedRaw = '',
  isRendering = false;
const filters = {
  search: '',
  group: 'all',
  region: 'all',
  owned: false,
  locked: false,
  resource: '',
};
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 5000);
}
function save() {
  if (saveBlocked) return;
  try {
    state.savedAt = Date.now();
    lastSavedRaw = JSON.stringify(state);
    localStorage.setItem(SAVE_KEY, lastSavedRaw);
    $('#save-state').textContent = 'Lokal gespeichert';
  } catch {
    saveBlocked = true;
    $('#save-state').textContent = 'Speichern nicht verfügbar';
    $('#save-message').textContent =
      'Automatisches Speichern ist nicht verfügbar. Bitte sichere deinen Spielstand als Datei.';
    toast('Speichern ist nicht verfügbar. Bitte sichere deinen Spielstand im Menü.');
  }
}
try {
  const current = localStorage.getItem(SAVE_KEY),
    legacy = current ? null : localStorage.getItem(LEGACY_KEY),
    raw = current || legacy;
  if (raw) {
    state = parseSave(raw);
    const seconds = (Date.now() - state.savedAt) / 1000;
    advance(state, seconds);
    if (legacy) {
      localStorage.setItem('morgenland.backup.v1', legacy);
      setTimeout(
        () => toast('Dein bisheriger Spielstand wurde übernommen. Die Welt geht jetzt weiter.'),
        500,
      );
    } else if (seconds > 60)
      setTimeout(
        () =>
          toast(
            `${formatDuration(Math.min(seconds, OFFLINE_LIMIT))} Offline-Fortschritt berechnet.`,
          ),
        500,
      );
  }
} catch {
  saveBlocked = true;
  $('#save-message').textContent =
    'Ein Spielstand konnte nicht gelesen werden und bleibt unverändert erhalten. Lade eine Sicherung, bevor du weiterspielst.';
  setTimeout(() => {
    toast(
      'Spielstand konnte nicht geladen werden. Die vorhandenen Daten wurden nicht überschrieben.',
    );
    $('#settings').showModal();
  }, 500);
}
function costHTML(c) {
  return Object.entries(c)
    .map(
      ([k, v]) =>
        `<button class="cost-chip ${state.r[k] + 1e-8 < v ? 'missing' : ''} ${v > capacity(state, k) ? 'overcap' : ''}" data-action="resource" data-id="${k}" title="${resources[k].name}: ${formatNumber(state.r[k])} von ${formatNumber(v)}${v > capacity(state, k) ? ' · Lager zu klein' : ''}">${icon(k)} ${formatCompact(v)} ${resources[k].name}${v > capacity(state, k) ? ' ↑' : ''}</button>`,
    )
    .join('');
}
function resourceButton(k, amount, cls = '') {
  return /* HTML */ `<button class="${cls}" data-action="resource" data-id="${k}">
    ${icon(k)} ${amount === undefined ? '' : formatDecimal(amount) + ' '}${resources[k].name}
  </button>`;
}
function lockReason(item) {
  if (!regionOpen(state, item.region ?? 0))
    return regions[item.region].name + ' erschließen (Projekt ' + regions[item.region].stage + ').';
  if (item.tech && !state.tech.includes(item.tech))
    return 'Forschung: ' + research.find((t) => t.id === item.tech).name;
  return '';
}
function flowHTML(b) {
  const m = multiplier(state, b);
  return /* HTML */ `<div class="flow">
    ${Object.entries(b.input)
      .map(([k, v]) => resourceButton(k, v, 'input'))
      .join(
        '<span>+</span>',
      )}${Object.keys(b.input).length ? '<span class="arrow">→</span>' : '<small>Erzeugt</small>'}${Object.entries(
      b.out,
    )
      .map(([k, v]) => resourceButton(k, v * m))
      .join('<span>+</span>')}<small>/s</small>
  </div>`;
}
function renderBuilding(b) {
  const locked = !unlocked(state, b),
    owned = state.b[b.id] || 0,
    n = quantity === 'max' ? Math.max(1, maxAffordable(state, b)) : quantity,
    c = costs(state, b, n),
    st = report.status[b.id],
    paused = state.paused.includes(b.id);
  const status = owned
    ? paused
      ? 'Pausiert'
      : st?.reason === 'full'
        ? 'Lager voll'
        : st?.reason === 'input'
          ? `${resources[st.resource].name} fehlt · ${Math.round(st.efficiency * 100)} %`
          : `Läuft · ${Math.round((st?.efficiency ?? 1) * 100)} %`
    : 'Noch nicht gebaut';
  return /* HTML */ `<article class="building ${locked ? 'locked' : ''}">
    <div class="building-main">
      <div class="building-heading">
        <h3>${b.name}</h3>
        <span class="building-count">${owned} gebaut</span>
      </div>
      ${flowHTML(b)}
      <div class="building-status ${st?.reason === 'input' ? 'warning' : ''}">
        <span>${status}</span
        >${owned ? `<button class="pause" data-action="toggle" data-id="${b.id}" aria-label="${b.name} ${paused ? 'fortsetzen' : 'pausieren'}">${icon(paused ? 'play' : 'pause')}${paused ? 'Fortsetzen' : 'Pause'}</button>` : ''}
        <details data-disclosure="building-${b.id}">
          <summary>Details</summary>
          <p>${b.desc} ${regions[b.region].name} · ${groups[b.group]}.</p>
        </details>
      </div>
    </div>
    <div class="buy-area">
      ${locked ? `<div class="lock-reason">${icon('lock')} ${lockReason(b)}</div><button class="text-button" data-action="${!regionOpen(state, b.region) ? 'region' : 'technology'}" data-id="${!regionOpen(state, b.region) ? b.region : b.tech}">Voraussetzung ansehen</button>` : `<div class="cost-list" aria-label="Baukosten">${costHTML(c)}</div><button class="buy-button" data-action="build" data-id="${b.id}" ${canPay(state, c) && owned + n <= 500 ? '' : 'disabled'}>${icon('plus')}${n} bauen</button>`}
    </div>
  </article>`;
}

function gatherHTML() {
  return /* HTML */ `<div class="gather-actions">
    ${['scrap', 'water', 'seed', 'wood']
      .filter((k) => unlocked(state, resources[k]))
      .map(
        (k) =>
          `<button class="gather-button" data-action="gather" data-id="${k}">${icon(k)} ${resources[k].name} sammeln <span>+${k === 'seed' ? 1 : 3}</span></button>`,
      )
      .join('')}
  </div>`;
}
function nextStep() {
  if (!state.b.collector)
    return {
      title: 'Baue deinen ersten Taukollektor',
      text: 'Sammle 15 Schrott. Dein erster Taukollektor bringt anschließend automatisch Wasser.',
      action: 'resource',
      id: 'water',
      label: 'Wasserproduktion ansehen',
    };
  if (!state.b.scavenger)
    return {
      title: 'Schrott automatisch sammeln',
      text: 'Ein Sammelposten gewinnt Schrott für neue Gebäude. Du brauchst 20 Schrott und 10 Wasser.',
      action: 'resource',
      id: 'scrap',
      label: 'Sammelposten bauen',
    };
  const p = projects[state.stage];
  if (!p)
    return {
      title: 'Eine Welt ist zurück.',
      text: 'Alle sieben Regionen leben. Du kannst dein Versorgungsnetz weiter ausbauen und optimieren.',
      action: 'view',
      id: 'world',
      label: 'Deine Welt ansehen',
    };
  const needed = research.find((t) => t.id === p.requires);
  const missingTech = (id) => {
    const t = research.find((t) => t.id === id);
    const pre = t.requires.find((k) => !state.tech.includes(k));
    return pre ? missingTech(pre) : t;
  };
  if (!state.tech.includes(p.requires)) {
    const t = missingTech(p.requires);
    return {
      title: t.name,
      text: t.desc,
      action: 'technology',
      id: t.id,
      label: 'Forschung ansehen',
    };
  }
  const wait = eta(state, p.cost);
  if (wait.kind === 'storage')
    return {
      title: 'Dein Lager braucht mehr Platz',
      text: `Für „${p.name}“ reicht dein ${resources[wait.resource].name}-Lager noch nicht. Erweitere es oder baue das Zentrallager aus.`,
      action: 'resource',
      id: wait.resource,
      label: 'Lager erweitern',
    };
  if (wait.kind === 'production')
    return {
      title: 'Sorge für Nachschub',
      text: `Für „${p.name}“ fehlt ${resources[wait.resource].name}. Baue die passende Produktionskette auf oder behebe ihren Engpass.`,
      action: 'resource',
      id: wait.resource,
      label: resources[wait.resource].name + ' ansehen',
    };
  return {
    title: p.name,
    text:
      wait.kind === 'ready'
        ? 'Alle Vorräte sind bereit. Du kannst dein nächstes Wiederaufbauprojekt abschließen.'
        : 'Deine Produktion arbeitet am nächsten Projekt. Die fehlenden Vorräte siehst du im Projekt oben.',
    action: 'goal',
    id: '',
    label: 'Projekt ansehen',
  };
}
function worldCard() {
  return /* HTML */ `<section class="world-card">
    <div class="section-title">
      <h2>Deine Verbindungen</h2>
      <span
        >${regions.filter((r, i) => regionOpen(state, i)).length} von 7 Regionen erschlossen</span
      >
    </div>
    ${mapSVG(state)}
  </section>`;
}

function overview() {
  const next = nextStep(),
    owned = buildings.filter((b) => state.b[b.id]),
    preview = owned.length
      ? owned.slice(0, 5)
      : buildings.filter((b) => unlocked(state, b)).slice(0, 3),
    shortages = Object.keys(resources).filter((k) => planned.net[k] < -0.005);
  return /* HTML */ `<section class="next-step">
      <div>
        ${icon('leaf')}
        <div>
          <h2>${next.title}</h2>
          <p>${next.text}</p>
        </div>
      </div>
      <button class="primary" data-action="${next.action}" data-id="${next.id}">
        ${next.label}
      </button>
    </section>
    <section class="gather-section">
      <div class="section-title">
        <h2>Ressourcen sammeln</h2>
        <span>Hilf deiner Produktion auf die Sprünge.</span>
      </div>
      ${gatherHTML()}
    </section>
    ${shortages.length ? `<section class="shortages"><h2>Hier fehlt Nachschub</h2><div>${shortages.map((k) => `<button data-action="resource" data-id="${k}">${icon(k)}${resources[k].name}<span>${formatSigned(planned.net[k])}/s bei Volllast</span>${icon('chevron')}</button>`).join('')}</div></section>` : ''}
    <section>
      <div class="section-title">
        <h2>${owned.length ? 'Deine Produktion' : 'Deine ersten Gebäude'}</h2>
        <button class="text-button" data-view="production">
          Alle Gebäude ansehen ${icon('arrow')}
        </button>
      </div>
      <div class="building-list">${preview.map(renderBuilding).join('')}</div>
    </section>
    <details class="disclosure-section" data-disclosure="balance">
      <summary>Alle Ressourcenflüsse <span>Erzeugung, Verbrauch und Vorräte</span></summary>
      ${balanceTable()}
    </details>
    <section class="storage-section">${warehouseHTML()}</section>`;
}

function balanceTable() {
  const visible = visibleResources(state);
  return /* HTML */ `<div class="panel table-wrap">
    <table class="balance-table">
      <thead>
        <tr>
          <th>Ressource</th>
          <th>Erzeugung</th>
          <th>Verbrauch</th>
          <th>Bilanz</th>
          <th>Vorrat</th>
        </tr>
      </thead>
      <tbody>
        ${visible.map((k) => `<tr><td>${resourceButton(k)}</td><td>+${formatDecimal(report.generation[k] || 0)}</td><td>−${formatDecimal(report.consumption[k] || 0)}</td><td class="${report.net[k] < -0.005 ? 'negative' : ''}">${formatSigned(report.net[k])}</td><td>${formatCompact(state.r[k])} / ${formatCompact(capacity(state, k))}</td></tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}
function warehouseHTML() {
  return /* HTML */ `<div class="storage-panel">
    <div>
      <h2>Zentrallager <small>Stufe ${state.storage}</small></h2>
      <p>
        Alle Lager um 70 % erweitern: ${formatNumber(baseCapacity(state))} →
        ${formatNumber(Math.floor(baseCapacity(state) * 1.7))}.
      </p>
      <div class="cost-list">${costHTML(storageCost(state))}</div>
    </div>
    <button
      class="buy-button"
      data-action="storage"
      ${canPay(state, storageCost(state)) && state.storage < 30 ? '' : 'disabled'}
    >
      Lager erweitern
    </button>
  </div>`;
}

function productionView() {
  const list = buildings.filter(
    (b) =>
      (filters.locked || unlocked(state, b)) &&
      (!filters.owned || state.b[b.id]) &&
      (filters.group === 'all' || b.group === filters.group) &&
      (filters.region === 'all' || b.region === Number(filters.region)) &&
      (!filters.search ||
        [
          b.name,
          b.desc,
          ...Object.keys(b.out).map((k) => resources[k].name),
          ...Object.keys(b.input).map((k) => resources[k].name),
        ]
          .join(' ')
          .toLowerCase()
          .includes(filters.search)),
  );
  return /* HTML */ `<div class="section-title" style="margin-top:0">
      <h2>
        ${filters.region === 'all' ? 'Deine Produktionsgebäude' : regions[filters.region].name}
      </h2>
      <span>${list.length} von ${buildings.length} Gebäudetypen</span>
    </div>
    <div class="building-list">
      ${list.length ? list.map(renderBuilding).join('') : '<div class="empty">Keine passenden Gebäude. Passe die Filter an oder zeige gesperrte Gebäude.</div>'}
    </div>
    <section class="panel wide-panel">${warehouseHTML()}</section>`;
}
function renderTechnology(t) {
  const done = state.tech.includes(t.id),
    ready = researchReady(state, t),
    missing = t.requires.filter((id) => !state.tech.includes(id));
  return /* HTML */ `<article class="research-card" id="tech-${t.id}">
    <div>
      <h3>${t.name}</h3>
      <p>${t.desc}</p>
      <span class="research-location">${regions[t.region].name}</span
      >${!done && !ready ? `<div class="lock-reason">${!regionOpen(state, t.region) ? regions[t.region].name + ' erschließen.' : 'Vorher: ' + missing.map((id) => research.find((t) => t.id === id).name).join(' · ')}</div>` : ''}
    </div>
    <div class="research-action">
      ${done ? `<span class="done">${icon('check')} Erforscht</span>` : `<div class="cost-list">${costHTML(t.cost)}</div><button class="buy-button" data-action="research" data-id="${t.id}" ${ready && canPay(state, t.cost) ? '' : 'disabled'}>Erforschen</button>`}
    </div>
  </article>`;
}

function researchView() {
  const list = research.filter(
    (t) =>
      researchFilter === 'all' ||
      (researchFilter === 'done'
        ? state.tech.includes(t.id)
        : regionOpen(state, t.region) && !state.tech.includes(t.id)),
  );
  return /* HTML */ `<div class="section-title" style="margin-top:0">
      <h2>${researchFilter === 'done' ? 'Wissen, das bleibt.' : 'Neue Möglichkeiten.'}</h2>
      <span>${state.tech.length} / ${research.length} erforscht</span>
    </div>
    <div class="research-list">
      ${list.length ? list.map(renderTechnology).join('') : '<div class="empty">Hier gibt es gerade keine Forschung. Neue Regionen eröffnen weitere Möglichkeiten.</div>'}
    </div>`;
}
function renderRegion(r, i) {
  const open = regionOpen(state, i),
    done = state.stage >= r.finish;
  return /* HTML */ `<article class="region ${open ? '' : 'locked'}" id="region-${i}">
    <div class="region-status">${icon(done ? 'check' : open ? 'map' : 'lock')}</div>
    <div>
      <div class="region-heading">
        <h3>${r.name}</h3>
        <span class="badge">${done ? 'Wiederbelebt' : open ? 'Erschlossen' : 'Unentdeckt'}</span>
      </div>
      <p>${r.desc}</p>
      <div class="unlocks">${r.unlocks}</div>
      ${open ? `<button class="text-button" data-action="region-build" data-id="${i}">Gebäude ansehen ${icon('arrow')}</button>` : `<p class="lock-reason">Nach Projekt ${r.stage}: ${projects[r.stage - 1].name}</p>`}
    </div>
  </article>`;
}

function worldView() {
  return (
    worldCard() +
    `<div class="region-grid">${regions.map(renderRegion).join('')}</div><div class="section-title"><h2>Der Weg zurück ins Leben.</h2><span>${state.stage} von ${projects.length} Projekten</span></div><div class="panel project-history">${projects.map((p, i) => `<div class="history-row"><span>${i < state.stage ? '✓' : String(i + 1).padStart(2, '0')}</span><div><h3>${p.name} ${i === state.stage ? '· Dein aktuelles Ziel' : ''}</h3><p>${p.desc}</p><small>${regions[p.region].name} · ${i < state.stage ? 'Abgeschlossen' : i === state.stage ? 'Jetzt verfügbar' : 'Späteres Projekt'}</small>${i >= state.stage ? `<div class="cost-list">${costHTML(p.cost)}</div>` : ''}</div></div>`).join('')}</div>`
  );
}
function chainHTML(k, depth = 0, seen = new Set()) {
  if (depth > 5 || seen.has(k)) return '';
  const next = seen;
  next.add(k);
  const producers = buildings.filter((b) => b.out[k]),
    preferred = producers.find((b) => unlocked(state, b)) || producers[0];
  if (!preferred) return '';
  const inputs = Object.keys(preferred.input);
  return `${inputs
    .map((input) => chainHTML(input, depth + 1, next))
    .filter(Boolean)
    .join(
      '',
    )}<div class="chain-row"><small>${preferred.name} · ${regions[preferred.region].short}</small><div class="chain">${inputs.length ? inputs.map((input) => resourceButton(input, undefined, 'chain-node')).join('<span class="chain-arrow">+</span>') : '<span class="muted">Natürliche Quelle</span>'}<span class="chain-arrow">→</span>${resourceButton(k, undefined, 'chain-node')}</div></div>`;
}
function resourceView() {
  const k = selectedResource,
    r = resources[k],
    cap = capacity(state, k),
    producers = buildings.filter((b) => b.out[k]),
    consumers = buildings.filter((b) => b.input[k]),
    pinned = state.pins.includes(k);
  return /* HTML */ `<section class="resource-summary">
      <div class="resource-detail-head">
        <div class="stock-total">
          ${icon(k)}<strong>${formatNumber(state.r[k])}</strong
          ><span>von ${formatNumber(cap)} im Lager</span>
        </div>
        <button class="quiet" data-action="pin" data-id="${k}" aria-pressed="${pinned}">
          ${icon('pin')}${pinned ? 'Gemerkt' : 'Merken'}
        </button>
      </div>
      <dl class="resource-metrics">
        <div>
          <dt>Erzeugung</dt>
          <dd>+${formatDecimal(report.generation[k] || 0)}<small>/s</small></dd>
        </div>
        <div>
          <dt>Verbrauch</dt>
          <dd>−${formatDecimal(report.consumption[k] || 0)}<small>/s</small></dd>
        </div>
        <div>
          <dt>Bilanz</dt>
          <dd class="${report.net[k] < -0.005 ? 'negative' : ''}">
            ${formatSigned(report.net[k])}<small>/s</small>
          </dd>
        </div>
        <div>
          <dt>Bei Volllast</dt>
          <dd class="${planned.net[k] < -0.005 ? 'negative' : ''}">
            ${formatSigned(planned.net[k])}<small>/s</small>
          </dd>
        </div>
      </dl>
      <p class="balance-note">
        ${unlocked(state, r) ? (report.net[k] > 0 ? 'Bei aktuellem Nettofluss in etwa ' + formatDuration((cap - state.r[k]) / report.net[k]) + ' voll.' : report.net[k] < 0 ? 'Bei aktuellem Nettofluss in etwa ' + formatDuration(state.r[k] / -report.net[k]) + ' aufgebraucht.' : 'Der Vorrat bleibt aktuell stabil.') : lockReason(r)}
        Volllast zeigt den Bedarf, wenn alle gebauten Betriebe arbeiten.
      </p>
    </section>
    ${['water', 'scrap', 'seed', 'wood'].includes(k) && unlocked(state, r) ? `<button class="gather-button single-gather" data-action="gather" data-id="${k}">${icon(k)}${r.name} sammeln <span>+${k === 'seed' ? 1 : 3}</span></button>` : ''}
    <div class="section-title">
      <h2>Herstellen</h2>
      <span>${producers.length} ${producers.length === 1 ? 'Möglichkeit' : 'Möglichkeiten'}</span>
    </div>
    <div class="building-list">${producers.map(renderBuilding).join('')}</div>
    ${consumers.length ? `<details class="disclosure-section" data-disclosure="consumers-${k}"><summary>Wird hier verbraucht <span>${consumers.length} Gebäudetypen</span></summary><div class="building-list">${consumers.map(renderBuilding).join('')}</div></details>` : ''}
    <details class="disclosure-section" data-disclosure="chain-${k}">
      <summary>Produktionskette ansehen <span>Woher kommen die Zutaten?</span></summary>
      <p>Ein möglicher Produktionsweg. Klicke auf eine Zutat, um ihre Herstellung zu sehen.</p>
      ${chainHTML(k)}
    </details>
    <section class="storage-section">
      <div class="storage-panel">
        <div>
          <h2>${r.name}-Lager <small>Stufe ${state.stores[k] || 0}</small></h2>
          <p>Kapazität verdoppeln: ${formatNumber(cap)} → ${formatNumber(cap * 2)}.</p>
          <div class="cost-list">${costHTML(storageCost(state, k))}</div>
        </div>
        <button
          class="buy-button"
          data-action="storage"
          data-id="${k}"
          ${unlocked(state, r) && canPay(state, storageCost(state, k)) && (state.stores[k] || 0) < 30 ? '' : 'disabled'}
        >
          Lager verdoppeln
        </button>
      </div>
    </section>`;
}

function journalView() {
  return /* HTML */ `<article class="journal-entry">
      <small>DER ANFANG</small>
      <h2>Wir sind angekommen.</h2>
      <p>
        Eine alte Pumpstation, trockener Boden und viel zu viel Stille. Aber die Sonne scheint noch.
        Und irgendwo unter dem Staub wartet ein Samenkorn.
      </p>
    </article>
    ${projects
      .slice(0, state.stage)
      .map(
        (p, i) =>
          `<article class="journal-entry"><small>PROJEKT ${String(i + 1).padStart(2, '0')} · ${regions[p.region].name.toUpperCase()}</small><h2>${p.name}</h2><p>${p.reward}</p></article>`,
      )
      .reverse()
      .join(
        '',
      )}${!state.stage ? '<div class="empty">Mit jedem abgeschlossenen Projekt wächst die Geschichte deiner Welt.</div>' : ''}`;
}
function renderResources() {
  const visible = visibleResources(state);
  $('#resource-count').textContent = visible.length + '/' + Object.keys(resources).length;
  $('#resource-list').innerHTML =
    Object.entries(groups)
      .map(([group, name]) => {
        const list = visible.filter(
          (k) =>
            resources[k].group === group &&
            resources[k].name.toLowerCase().includes(filters.resource),
        );
        return list.length
          ? `<h3 class="resource-group">${name}</h3>` +
              list
                .map(
                  (k) =>
                    `<button class="resource-row ${view === 'resource' && selectedResource === k ? 'active' : ''}" data-action="resource" data-id="${k}" aria-label="${resources[k].name}: ${formatNumber(state.r[k])}, ${formatSigned(report.net[k])} pro Sekunde">${icon(k, 'resource-symbol')}<span class="resource-name">${resources[k].name}</span><strong class="resource-number">${formatCompact(state.r[k])}</strong><span class="resource-cap">${Math.floor((state.r[k] / capacity(state, k)) * 100)} % voll</span><span class="resource-net ${report.net[k] < -0.005 ? 'negative' : ''}">${formatSigned(report.net[k])}/s</span></button>`,
                )
                .join('')
          : '';
      })
      .join('') || '<p class="muted">Keine Ressource gefunden. Versuche einen anderen Namen.</p>';
  const pins = state.pins.filter((k) => visible.includes(k));
  $('#pinned').innerHTML = pins.length
    ? '<span class="pin-label">Gemerkt</span>' +
      pins
        .map(
          (k) =>
            `<button class="pin-card" data-action="resource" data-id="${k}">${icon(k)}<span>${resources[k].name}</span><strong>${formatCompact(state.r[k])}</strong></button>`,
        )
        .join('')
    : '';
}

function renderProject() {
  const p = projects[state.stage],
    wait = p ? eta(state, p.cost) : null,
    needed = p && !state.tech.includes(p.requires),
    percent = p
      ? Math.floor(
          (Object.entries(p.cost).reduce((sum, [k, v]) => sum + Math.min(1, state.r[k] / v), 0) /
            Object.keys(p.cost).length) *
            100,
        )
      : 100;
  $('#goal-summary').innerHTML =
    `<span class="goal-label">${p ? 'Nächstes Projekt' : 'Geschafft'}</span><strong>${p ? p.name : 'Alle Regionen leben wieder'}</strong><span class="goal-progress">${p ? `Vorräte ${percent} % · ${state.stage + 1}/14` : '14/14 abgeschlossen'}</span>${icon('chevron')}`;
  $('#active-project').innerHTML =
    `<article class="project"><div class="project-description"><p>${p ? p.desc : 'Du hast alle sieben Regionen wiederbelebt. Deine Produktion kann weiterwachsen.'}</p><p class="reward">${p ? p.reward : 'Das Archiv bewahrt Saatgut und Wissen für die Zukunft.'}</p>${needed ? `<button class="text-button" data-action="technology" data-id="${p.requires}">${icon('lock')} Forschung: ${research.find((t) => t.id === p.requires).name}</button>` : ''}</div><div class="project-requirements"><div class="project-costs">${
      p
        ? Object.entries(p.cost)
            .map(
              ([k, v]) =>
                `<button class="project-resource" data-action="resource" data-id="${k}"><span>${icon(k)}${resources[k].name}</span><b>${formatCompact(Math.min(v, state.r[k]))} / ${formatCompact(v)}${v > capacity(state, k) ? ' · Lager zu klein' : ''}</b><div class="meter"><i style="width:${Math.min(100, (state.r[k] / v) * 100)}%"></i></div></button>`,
            )
            .join('')
        : ''
    }</div><div class="project-action"><span class="eta">${p ? (wait.kind === 'ready' ? 'Vorräte vollständig' : wait.kind === 'storage' ? 'Lager erweitern: ' + resources[wait.resource].name : wait.kind === 'production' ? 'Nachschub fehlt: ' + resources[wait.resource].name : 'Noch ca. ' + formatDuration(wait.seconds) + ' bei aktuellem Fluss') : ''}</span><button class="primary" data-action="restore" ${p && !needed && canPay(state, p.cost) ? '' : 'disabled'}>${p ? 'Projekt abschließen' : 'Abgeschlossen'}</button></div></div></article>`;
}

function render() {
  if (isRendering) return;
  isRendering = true;
  try {
    report = productionReport(state);
    planned = plannedRates(state);
    const disclosures = all('#content details[open][data-disclosure]').map(
      (e) => e.dataset.disclosure,
    );
    const focus = document.activeElement,
      disclosureFocus =
        focus?.tagName === 'SUMMARY' ? focus.parentElement.dataset.disclosure : null,
      viewFocus = focus?.dataset.view,
      marker = focus?.dataset.action
        ? { action: focus.dataset.action, id: focus.dataset.id }
        : null,
      where = focus?.closest('#content')
        ? '#content'
        : focus?.closest('#resource-list')
          ? '#resource-list'
          : focus?.closest('#active-project')
            ? '#active-project'
            : focus?.closest('#pinned')
              ? '#pinned'
              : null;
    const titles = {
      overview: ['Dein Außenposten', 'Hier siehst du, was läuft und was als Nächstes ansteht.'],
      production: ['Produktion', 'Gebäude bauen, Nachschub planen und Engpässe beheben.'],
      research: ['Forschung', 'Neue Möglichkeiten für deinen Wiederaufbau.'],
      world: ['Deine Welt', 'Sieben Regionen, die nach und nach wieder aufleben.'],
      resource: [resources[selectedResource].name, 'Vorrat, Herstellung und Verbrauch.'],
      journal: ['Tagebuch', 'Die Fortschritte deines Wiederaufbaus.'],
    };
    $('#page-title').textContent = titles[view][0];
    $('#page-subtitle').textContent = titles[view][1];
    all('.navigation [data-view]').forEach((b) =>
      b.classList.toggle(
        'selected',
        b.dataset.view === view || (view === 'resource' && b.dataset.view === 'production'),
      ),
    );
    $('#building-count').textContent = Object.values(state.b).reduce((a, b) => a + b, 0);
    $('#research-count').textContent = state.tech.length + '/' + research.length;
    $('#region-count').textContent = regions.filter((r, i) => regionOpen(state, i)).length + '/7';
    $('#production-toolbar').hidden = view !== 'production';
    $('#quantity-toolbar').hidden = !['production', 'resource'].includes(view);
    $('#research-toolbar').hidden = view !== 'research';
    $('#pinned').hidden = view === 'resource';
    renderResources();
    renderProject();
    $('#content').innerHTML = {
      overview,
      production: productionView,
      research: researchView,
      world: worldView,
      resource: resourceView,
      journal: journalView,
    }[view]();
    all('#content details[data-disclosure]').forEach((e) => {
      e.open = disclosures.includes(e.dataset.disclosure);
    });
    $('#playtime').textContent = 'Aktive Weltzeit: ' + formatDuration(state.elapsed);
    if (disclosureFocus) {
      all('#content details[data-disclosure]')
        .find((e) => e.dataset.disclosure === disclosureFocus)
        ?.querySelector('summary')
        ?.focus({ preventScroll: true });
    } else if (viewFocus && where) {
      [...$(where).querySelectorAll('[data-view]')]
        .find((e) => e.dataset.view === viewFocus)
        ?.focus({ preventScroll: true });
    }
    if (marker && where) {
      const same = [...$(where).querySelectorAll('[data-action]')].find(
        (e) => e.dataset.action === marker.action && e.dataset.id === marker.id,
      );
      if (same && !same.disabled) same.focus({ preventScroll: true });
    }
  } finally {
    isRendering = false;
  }
}
function changeView(next) {
  view = next;
  render();
}
function scrollContent() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function route(action, id) {
  if (action === 'goal') {
    $('#goal-drawer').open = true;
    $('#goal-drawer').scrollIntoView({ block: 'start' });
    return true;
  }
  if (action === 'building') {
    filters.search = buildings.find((b) => b.id === id).name.toLowerCase();
    filters.group = 'all';
    filters.region = 'all';
    filters.owned = false;
    filters.locked = true;
    $('#building-search').value = filters.search;
    $('#group-filter').value = 'all';
    $('#region-filter').value = 'all';
    $('#owned-filter').checked = false;
    $('#locked-filter').checked = true;
    changeView('production');
    scrollContent();
    return true;
  }
  if (action === 'view') {
    changeView(id);
    scrollContent();
    return true;
  }
  if (action === 'resource') {
    selectedResource = id;
    changeView('resource');
    $('.layout').classList.remove('resources-open');
    scrollContent();
    return true;
  }
  if (action === 'region') {
    changeView('world');
    $('#region-' + id)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    return true;
  }
  if (action === 'region-build') {
    filters.region = String(id);
    filters.locked = true;
    filters.group = 'all';
    filters.search = '';
    filters.owned = false;
    $('#region-filter').value = id;
    $('#locked-filter').checked = true;
    $('#group-filter').value = 'all';
    $('#building-search').value = '';
    $('#owned-filter').checked = false;
    changeView('production');
    scrollContent();
    return true;
  }
  if (action === 'technology') {
    researchFilter = 'all';
    all('[data-research-filter]').forEach((b) =>
      b.classList.toggle('selected', b.dataset.researchFilter === 'all'),
    );
    changeView('research');
    $('#tech-' + id)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    return true;
  }
  return false;
}
function syncClock() {
  const now = Date.now();
  advance(state, Math.max(0, (now - last) / 1000));
  last = now;
}
$('#group-filter').insertAdjacentHTML(
  'beforeend',
  Object.entries(groups)
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join(''),
);
$('#region-filter').insertAdjacentHTML(
  'beforeend',
  regions.map((r, i) => `<option value="${i}">${r.name}</option>`).join(''),
);
for (const [id, key] of [
  ['building-search', 'search'],
  ['resource-search', 'resource'],
])
  $('#' + id).addEventListener('input', (e) => {
    filters[key] = e.target.value.toLowerCase().trim();
    render();
  });
for (const [id, key] of [
  ['group-filter', 'group'],
  ['region-filter', 'region'],
])
  $('#' + id).onchange = (e) => {
    filters[key] = e.target.value;
    render();
  };
for (const [id, key] of [
  ['owned-filter', 'owned'],
  ['locked-filter', 'locked'],
])
  $('#' + id).onchange = (e) => {
    filters[key] = e.target.checked;
    render();
  };
$('#mobile-resources').onclick = () => {
  $('.layout').classList.toggle('resources-open');
  if ($('.layout').classList.contains('resources-open'))
    $('.resource-sidebar').scrollIntoView({ block: 'start', behavior: 'instant' });
};
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action],button');
  if (!target || target.disabled) return;
  if (target.dataset.help) {
    $('#settings').showModal();
    return;
  }
  if (target.dataset.view) {
    changeView(target.dataset.view);
    return;
  }
  if (target.dataset.quantity) {
    quantity = target.dataset.quantity === 'max' ? 'max' : Number(target.dataset.quantity);
    all('[data-quantity]').forEach((b) => b.classList.toggle('selected', b === target));
    render();
    return;
  }
  if (target.dataset.researchFilter) {
    researchFilter = target.dataset.researchFilter;
    all('[data-research-filter]').forEach((b) => b.classList.toggle('selected', b === target));
    render();
    return;
  }
  const action = target.dataset.action,
    id = target.dataset.id;
  if (!action) return;
  if (route(action, id)) {
    if ($('#command-dialog').open) $('#command-dialog').close();
    return;
  }
  syncClock();
  const previous = state.stage;
  if (act(state, action, id, quantity)) {
    if (action === 'restore') toast(projects[previous].reward);
    else if (action === 'research') toast('Erforscht: ' + research.find((t) => t.id === id).name);
    else if (action === 'storage')
      toast(id ? resources[id].name + '-Lager verdoppelt.' : 'Alle Lager um 70 % erweitert.');
    render();
    save();
  }
});
document.addEventListener('keydown', (e) => {
  const el = e.target.closest('g[data-action]');
  if (el && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    route(el.dataset.action, el.dataset.id);
  }
});
$('#help').onclick = () => $('#settings').showModal();
$('#export').onclick = () => {
  syncClock();
  save();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'morgenland-spielstand-v2.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#import').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 200000) throw Error();
    const next = parseSave(await file.text());
    if (!confirm('Den aktuellen Spielstand durch diese Datei ersetzen?')) return;
    try {
      localStorage.setItem('morgenland.backup.before-import', JSON.stringify(state));
    } catch {}
    state = next;
    advance(state, Math.max(0, (Date.now() - state.savedAt) / 1000));
    last = Date.now();
    saveBlocked = false;
    save();
    render();
    $('#settings').close();
    toast('Deine Welt ist wieder da.');
  } catch {
    toast('Diese Datei enthält keinen gültigen Morgenland-Spielstand.');
  } finally {
    e.target.value = '';
  }
};
$('#reset').onclick = () => {
  if (
    !confirm(
      'Wirklich neu anfangen? Dein aktueller Fortschritt wird ersetzt. Sichere ihn vorher als Datei.',
    )
  )
    return;
  try {
    localStorage.setItem('morgenland.backup.before-reset', JSON.stringify(state));
  } catch {}
  state = fresh();
  last = Date.now();
  saveBlocked = false;
  save();
  changeView('overview');
  $('#settings').close();
  toast('Ein neuer Anfang.');
};
setInterval(() => {
  if (!document.hidden) {
    syncClock();
    render();
  }
}, 1000);
setInterval(() => {
  if (!document.hidden) save();
}, 10000);
document.addEventListener('visibilitychange', () => {
  syncClock();
  save();
  render();
});
window.addEventListener('pagehide', () => {
  syncClock();
  save();
});
// A newer save from another tab replaces this tab's stale snapshot without
// counting that tab's elapsed time for a second time.
window.addEventListener('storage', (e) => {
  if (e.key === SAVE_KEY && e.newValue && e.newValue !== lastSavedRaw) {
    try {
      state = parseSave(e.newValue);
      last = Date.now();
      render();
    } catch {}
  }
});
const searchCatalog = [
  ...Object.entries(resources).map(([id, r]) => ({
    id,
    action: 'resource',
    name: r.name,
    type: 'Ressource',
    hint: () => (unlocked(state, r) ? 'Vorrat und Produktion' : lockReason(r)),
    icon: id,
  })),
  ...buildings.map((b) => ({
    id: b.id,
    action: 'building',
    name: b.name,
    type: 'Gebäude',
    hint: () => regions[b.region].name,
    icon: Object.keys(b.out)[0],
  })),
  ...research.map((t) => ({
    id: t.id,
    action: 'technology',
    name: t.name,
    type: 'Forschung',
    hint: () => (state.tech.includes(t.id) ? 'Bereits erforscht' : regions[t.region].name),
    icon: 'knowledge',
  })),
  ...regions.map((r, id) => ({
    id: String(id),
    action: 'region',
    name: r.name,
    type: 'Region',
    hint: () => (regionOpen(state, id) ? 'Erschlossen' : 'Noch unentdeckt'),
    icon: 'map',
  })),
];
function renderSearch() {
  const query = $('#command-input').value.trim().toLowerCase();
  const results = searchCatalog
    .filter((item) =>
      query
        ? item.name.toLowerCase().includes(query)
        : item.action === 'resource' && state.pins.includes(item.id),
    )
    .slice(0, 12);
  $('#command-results').innerHTML = results.length
    ? results
        .map(
          (item) =>
            `<button data-action="${item.action}" data-id="${item.id}">${icon(item.icon)}<span><strong>${item.name}</strong><small>${item.type} · ${item.hint()}</small></span>${icon('chevron')}</button>`,
        )
        .join('')
    : '<p class="search-empty">Nichts gefunden. Versuche zum Beispiel „Wasser“, „Stahl“ oder „Solar“.</p>';
}
function openSearch() {
  $('#command-dialog').showModal();
  $('#command-input').value = '';
  renderSearch();
  $('#command-input').focus();
}
$('#open-search').onclick = openSearch;
$('#close-search').onclick = () => $('#command-dialog').close();
$('#command-input').addEventListener('input', renderSearch);
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    $('#command-dialog').open ? $('#command-dialog').close() : openSearch();
  }
});
$('#command-dialog').addEventListener('keydown', (e) => {
  const items = all('#command-results button'),
    index = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    items[Math.min(items.length - 1, index + 1)]?.focus();
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    index <= 0 ? $('#command-input').focus() : items[index - 1]?.focus();
  }
  if (e.key === 'Enter' && document.activeElement === $('#command-input')) {
    e.preventDefault();
    items[0]?.click();
  }
});
render();
