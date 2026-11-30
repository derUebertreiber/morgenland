import { networkView } from './expansion-view.mjs';
import { networkOpen, foundBase, networkAction, configureRoute } from './expansion.mjs';
import {
  tr,
  LANGUAGE_KEY,
  getLanguage,
  resolveLanguage,
  setLanguage,
  bindStaticTranslations,
} from './i18n.mjs';
import {
  TUTORIAL_KEY,
  initialTutorialMode,
  tutorialSteps,
  nextStep as suggestNextStep,
  buildingStatus,
  preferredProducer,
  resourceMessage,
} from './guidance.mjs';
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
let savedLanguage;
try {
  savedLanguage = localStorage.getItem(LANGUAGE_KEY);
} catch {}
setLanguage(resolveLanguage(savedLanguage, navigator.languages || [navigator.language]));
const translateShell = bindStaticTranslations(document);
translateShell();
$('#language-select').value = getLanguage();
let saveMessage = '';
function showSaveMessage(message) {
  saveMessage = message;
  $('#save-message').textContent = tr(message);
}
let state = fresh(),
  view = 'overview',
  productionMode = 'resources',
  catalogSearch = '',
  selectedBase = null,
  baseProduction = {},
  selectedResource = 'water',
  selectedBuilding = 'collector',
  selectedTechnology = null,
  hadSavedGame = false,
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
    $('#save-state').textContent = tr('Lokal gespeichert');
  } catch {
    saveBlocked = true;
    $('#save-state').textContent = tr('Speichern nicht verfügbar');
    showSaveMessage(
      'Automatisches Speichern ist nicht verfügbar. Bitte sichere deinen Spielstand als Datei.',
    );
    toast(tr('Speichern ist nicht verfügbar. Bitte sichere deinen Spielstand im Menü.'));
  }
}
try {
  const current = localStorage.getItem(SAVE_KEY),
    legacy = current ? null : localStorage.getItem(LEGACY_KEY),
    raw = current || legacy;
  hadSavedGame = !!raw;
  if (raw) {
    state = parseSave(raw);
    if (!Object.hasOwn(JSON.parse(raw), 'network')) {
      const backupKey = 'morgenland.backup.before-expansion';
      if (!localStorage.getItem(backupKey)) localStorage.setItem(backupKey, raw);
    }
    const seconds = (Date.now() - state.savedAt) / 1000;
    advance(state, seconds);
    if (legacy) {
      localStorage.setItem('morgenland.backup.v1', legacy);
      setTimeout(
        () => toast(tr('Dein bisheriger Spielstand wurde übernommen. Die Welt geht jetzt weiter.')),
        500,
      );
    } else if (seconds > 60)
      setTimeout(
        () =>
          toast(
            tr(
              '{0} Offline-Fortschritt berechnet.',
              formatDuration(Math.min(seconds, OFFLINE_LIMIT)),
            ),
          ),
        500,
      );
  }
} catch {
  saveBlocked = true;
  showSaveMessage(
    'Ein Spielstand konnte nicht gelesen werden und bleibt unverändert erhalten. Lade eine Sicherung, bevor du weiterspielst.',
  );
  setTimeout(() => {
    toast(
      tr(
        'Spielstand konnte nicht geladen werden. Die vorhandenen Daten wurden nicht überschrieben.',
      ),
    );
    $('#settings').showModal();
  }, 500);
}
let tutorialMode;
try {
  tutorialMode = initialTutorialMode(localStorage.getItem(TUTORIAL_KEY), hadSavedGame);
  if (tutorialMode === 'offer') localStorage.setItem(TUTORIAL_KEY, 'offer');
} catch {
  tutorialMode = initialTutorialMode(null, hadSavedGame);
}
function setTutorialMode(mode) {
  tutorialMode = mode;
  try {
    localStorage.setItem(TUTORIAL_KEY, mode);
  } catch {
    toast(tr('Die Einstellung der Einstiegshilfe gilt nur für diese Sitzung.'));
  }
}
function renderTutorial() {
  const host = $('#tutorial');
  host.hidden = !['offer', 'active'].includes(tutorialMode);
  if (host.hidden) return;
  let html;
  if (tutorialMode === 'offer') {
    html = `<div class="tutorial-heading"><h2>${tr('Neu hier?')}</h2><span>${tr('Optionale Einstiegshilfe')}</span></div><p>${tr('Baue deine erste Versorgungskette auf. Fünf kurze Schritte begleiten dich beim Spielen.')}</p><div class="tutorial-actions"><button class="primary" data-action="tutorial-start">${tr('Mit Starthilfe spielen')}</button><button class="text-button" data-action="tutorial-skip">${tr('Selbst entdecken')}</button></div>`;
  } else {
    const steps = tutorialSteps(state, report),
      index = steps.findIndex((step) => !step.done),
      current = steps[index];
    html = `<div class="tutorial-heading"><h2>${current ? current.title : tr('Deine erste Versorgungskette steht')}</h2><span role="status">${current ? tr('Schritt {0} von {1}', index + 1, steps.length) : tr('Alle fünf Schritte erledigt')}</span></div><p>${current ? current.text : tr('Du kannst sammeln, bauen, forschen und Projekte abschließen. Bei Engpässen zeigen dir die Produktionsketten, wo Nachschub fehlt.')}</p><div class="tutorial-actions">${current ? `<button class="primary" data-action="${current.action}" data-id="${current.id}">${current.label}</button><button class="text-button" data-action="tutorial-skip">${tr('Starthilfe beenden')}</button>` : `<button class="primary" data-action="tutorial-done">${tr('Weiter aufbauen')}</button>`}</div><details data-disclosure="tutorial-steps"><summary>${tr('Alle fünf Schritte ansehen')}</summary><ol>${steps.map((step) => `<li><strong>${step.title}${step.done ? ' ' + tr('· Erledigt') : ''}</strong><p>${step.text}</p><button class="text-button" data-action="${step.action}" data-id="${step.id}">${step.label}</button></li>`).join('')}</ol></details>`;
  }
  // Production ticks must not replace a focused tutorial button or reopen disclosures.
  if (host.dataset.rendered !== html) {
    host.innerHTML = html;
    host.dataset.rendered = html;
  }
}
function costHTML(c) {
  return Object.entries(c)
    .map(
      ([k, v]) =>
        `<button class="cost-chip ${state.r[k] + 1e-8 < v ? 'missing' : ''} ${v > capacity(state, k) ? 'overcap' : ''}" data-action="resource" data-id="${k}" title="${tr('{0}: {1} von {2}{3}', resources[k].name, formatNumber(state.r[k]), formatNumber(v), v > capacity(state, k) ? ' ' + tr('· Lager zu klein') : '')}">${icon(k)} ${formatCompact(v)} ${resources[k].name}${v > capacity(state, k) ? ' ↑' : ''}</button>`,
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
    return tr(
      '{0} erschließen (Projekt {1}).',
      regions[item.region].name,
      regions[item.region].stage,
    );
  if (item.tech && !state.tech.includes(item.tech))
    return tr('Forschung:') + ' ' + research.find((t) => t.id === item.tech).name;
  return '';
}
function flowHTML(b) {
  const m = multiplier(state, b);
  return /* HTML */ `<div class="flow">
    ${Object.entries(b.input)
      .map(([k, v]) => resourceButton(k, v, 'input'))
      .join(
        '<span>+</span>',
      )}${Object.keys(b.input).length ? '<span class="arrow">→</span>' : `<small>${tr('Erzeugt')}</small>`}${Object.entries(
      b.out,
    )
      .map(([k, v]) => resourceButton(k, v * m))
      .join('<span>+</span>')}<small>/s</small>
  </div>`;
}
function renderBuilding(b) {
  const locked = !unlocked(state, b),
    owned = state.b[b.id] || 0,
    n =
      view === 'overview'
        ? 1
        : quantity === 'max'
          ? Math.max(1, maxAffordable(state, b))
          : quantity,
    c = costs(state, b, n),
    st = report.status[b.id],
    paused = state.paused.includes(b.id);
  const status = buildingStatus(state, b, report).text;
  return /* HTML */ `<article
    class="building ${locked ? 'locked' : ''}"
    data-building="${b.id}"
    tabindex="-1"
  >
    <div class="building-main">
      <div class="building-heading">
        <h3>${b.name}</h3>
        <span class="building-count">${tr('{0} gebaut', owned)}</span>
      </div>
      <span class="production-label">${tr('Pro Gebäude und Sekunde')}</span>${flowHTML(b)}
      <div class="building-status ${st?.reason === 'input' ? 'warning' : ''}">
        <span>${status}</span
        >${owned ? `<button class="pause" data-action="toggle" data-id="${b.id}" aria-label="${b.name} ${paused ? tr('fortsetzen') : tr('pausieren')}">${icon(paused ? 'play' : 'pause')}${paused ? tr('Fortsetzen') : tr('Pause')}</button>` : ''}
        <details data-disclosure="building-${b.id}">
          <summary>${tr('Details')}</summary>
          <p>${b.desc} ${regions[b.region].name} · ${groups[b.group]}.</p>
        </details>
      </div>
    </div>
    <div class="buy-area">
      ${locked ? `<div class="lock-reason">${icon('lock')} ${lockReason(b)}</div><button class="text-button" data-action="${!regionOpen(state, b.region) ? 'region' : 'technology'}" data-id="${!regionOpen(state, b.region) ? b.region : b.tech}">${tr('Voraussetzung ansehen')}</button>` : `<div class="build-cost"><span class="production-label">${tr('Einmalige Baukosten · {0} Gebäude', n)}</span><div class="cost-list" aria-label="${tr('Baukosten')}">${costHTML(c)}</div></div><button class="buy-button" data-action="build" data-id="${b.id}" data-count="${n}" ${canPay(state, c) && owned + n <= 500 ? '' : 'disabled'}>${tr('{0}{1} bauen', icon('plus'), n)}</button>`}
    </div>
  </article>`;
}

function gatherHTML() {
  return /* HTML */ `<div class="gather-actions">
    ${['scrap', 'water', 'seed', 'wood']
      .filter((k) => unlocked(state, resources[k]))
      .map(
        (k) =>
          `<button class="gather-button" data-action="gather" data-id="${k}">${tr('{0} {1} sammeln', icon(k), resources[k].name)} <span>+${k === 'seed' ? 1 : 3}</span></button>`,
      )
      .join('')}
  </div>`;
}
function nextStep() {
  if (networkOpen(state))
    return {
      title: tr('Eine Welt wächst weiter'),
      text: tr('Gründe weitere Basen und verbinde ihre Produktion mit deiner Heimat.'),
      action: 'network',
      id: '',
      label: tr('Versorgungsnetz öffnen'),
    };
  return suggestNextStep(state, report);
}
function worldCard() {
  return /* HTML */ `<section class="world-card">
    <div class="section-title">
      <h2>${tr('Deine Verbindungen')}</h2>
      <span
        >${tr('{0} von 7 Regionen erschlossen', regions.filter((r, i) => regionOpen(state, i)).length)}</span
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
  return /* HTML */ `<section class="next-step" ${tutorialMode === 'active' ? 'hidden' : ''}>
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
        <h2>${tr('Ressourcen sammeln')}</h2>
        <span>${tr('Hilf deiner Produktion auf die Sprünge.')}</span>
      </div>
      ${gatherHTML()}
    </section>
    ${shortages.length ? `<section class="shortages"><h2>${tr('Hier fehlt Nachschub')}</h2><div>${shortages.map((k) => `<button data-action="resource" data-id="${k}">${icon(k)}${resources[k].name}<span>${tr('{0}/s bei Volllast', formatSigned(planned.net[k]))}</span>${icon('chevron')}</button>`).join('')}</div></section>` : ''}
    <section>
      <div class="section-title">
        <h2>${owned.length ? tr('Deine Produktion') : tr('Deine ersten Gebäude')}</h2>
        <button class="text-button" data-view="production" data-production-mode="buildings">
          ${tr('Alle Gebäude ansehen {0}', icon('arrow'))}
        </button>
      </div>
      <div class="building-list">${preview.map(renderBuilding).join('')}</div>
    </section>
    <details class="disclosure-section" data-disclosure="balance">
      <summary>
        ${tr('Alle Ressourcenflüsse')} <span>${tr('Erzeugung, Verbrauch und Vorräte')}</span>
      </summary>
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
          <th>${tr('Ressource')}</th>
          <th>${tr('Erzeugung')}</th>
          <th>${tr('Verbrauch')}</th>
          <th>${tr('Bilanz')}</th>
          <th>${tr('Vorrat')}</th>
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
      <h2>${tr('Zentrallager')} <small>${tr('Stufe {0}', state.storage)}</small></h2>
      <p>
        ${tr('Alle Lager um 70 % erweitern: {0} → {1}.', formatNumber(baseCapacity(state)), formatNumber(Math.floor(baseCapacity(state) * 1.7)))}
      </p>
      <div class="cost-list">${costHTML(storageCost(state))}</div>
    </div>
    <button
      class="buy-button"
      data-action="storage"
      ${canPay(state, storageCost(state)) && state.storage < 30 ? '' : 'disabled'}
    >
      ${tr('Lager erweitern')}
    </button>
  </div>`;
}

function resourceCatalog() {
  const visible = visibleResources(state);
  const query = catalogSearch.toLocaleLowerCase();
  let count = 0;
  const sections = Object.entries(groups)
    .map(([group, name]) => {
      const list = visible.filter((k) => {
        const producers = buildings.filter((b) => b.out[k]);
        return (
          resources[k].group === group &&
          (!query ||
            [resources[k].name, ...producers.map((b) => b.name)]
              .join(' ')
              .toLocaleLowerCase()
              .includes(query))
        );
      });
      count += list.length;
      if (!list.length) return '';
      return `<section class="resource-category"><h2>${name}</h2><div class="resource-directory">${list
        .map((k) => {
          const producers = buildings.filter(
            (b) => b.out[k] && (unlocked(state, b) || state.b[b.id]),
          );
          return `<button class="resource-category-row" data-action="resource" data-id="${k}">${icon(k)}<span class="category-description"><strong>${resources[k].name}</strong><small>${producers.length === 1 ? tr('1 Betrieb verfügbar') : tr('{0} Betriebe verfügbar', producers.length)}</small></span><span class="category-stock"><strong>${formatCompact(state.r[k])}</strong><small class="${report.net[k] < -0.005 ? 'negative' : ''}">${formatSigned(report.net[k])}/s</small></span>${icon('chevron')}</button>`;
        })
        .join('')}</div></section>`;
    })
    .join('');
  return `<p class="catalog-intro">${tr('Wähle einen Rohstoff. Dort findest du seine Sammler, Werke, Verbraucher und Lager.')}</p>${count ? sections : `<div class="empty"><p>${tr('Kein passender Rohstoff. Suche zum Beispiel nach Holz oder einem Betrieb.')}</p><button class="quiet" data-action="clear-catalog">${tr('Suche zurücksetzen')}</button></div>`}`;
}
function renderProductionNavigation() {
  const inProduction = ['production', 'resource', 'building'].includes(view);
  $('#production-navigation').hidden = !inProduction;
  const isCatalog = view === 'production' && productionMode === 'resources';
  $('#catalog-search-label').hidden = !isCatalog;
  $('#resource-picker-label').hidden = !['resource', 'building'].includes(view);
  all('[data-action="production-mode"]').forEach((button) =>
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.id === (view === 'production' ? productionMode : 'resources')),
    ),
  );
  if (!inProduction) return;
  const keys = visibleResources(state);
  const currentResource =
    view === 'building'
      ? Object.keys(buildings.find((b) => b.id === selectedBuilding).out)[0]
      : selectedResource;
  if (['resource', 'building'].includes(view) && !keys.includes(currentResource))
    keys.push(currentResource);
  const picker = $('#resource-picker');
  const options = Object.entries(groups)
    .map(([group, name]) => {
      const list = keys.filter((k) => resources[k].group === group);
      return list.length
        ? `<optgroup label="${name}">${list.map((k) => `<option value="${k}">${resources[k].name}</option>`).join('')}</optgroup>`
        : '';
    })
    .join('');
  // Keep the native picker open and stable while production ticks update stock.
  if (picker.dataset.options !== options) {
    picker.innerHTML = options;
    picker.dataset.options = options;
  }
  picker.value = currentResource;
}
function productionView() {
  if (productionMode === 'resources') return resourceCatalog();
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
        ${filters.region === 'all' ? tr('Deine Produktionsgebäude') : regions[filters.region].name}
      </h2>
      <span>${tr('{0} von {1} Gebäudetypen', list.length, buildings.length)}</span>
    </div>
    <div class="building-list">
      ${list.length ? list.map(renderBuilding).join('') : `<div class="empty">${tr('Keine passenden Gebäude. Passe die Filter an oder zeige gesperrte Gebäude.')}</div>`}
    </div>
    <section class="panel wide-panel">${warehouseHTML()}</section>`;
}
function buildingView() {
  const building = buildings.find((b) => b.id === selectedBuilding);
  const missingManual = Object.entries(costs(state, building)).filter(
    ([key, amount]) =>
      ['water', 'scrap', 'seed', 'wood'].includes(key) && unlocked(state, resources[key]),
  );
  return `<div class="building-list">${renderBuilding(building)}</div>${missingManual.length ? `<section class="gather-needed"><h2>${tr('Baumaterial sammeln')}</h2><p>${tr('Die Zahlen neben „bauen“ sind einmalige Kosten. Du kannst Vorräte sammeln oder auf deine Produzenten warten.')}</p><div class="gather-actions">${missingManual.map(([key]) => `<button class="gather-button" data-action="gather" data-id="${key}">${tr('{0}{1} sammeln', icon(key), resources[key].name)} <span>+${key === 'seed' ? 1 : 3}</span></button>`).join('')}</div></section>` : ''}<details class="disclosure-section" data-disclosure="building-chain-${building.id}"><summary>${tr('Versorgungskette verstehen')}</summary><p>${tr('Ein- und Ausgaben gelten pro Gebäude und Sekunde. Alle gebauten Betriebe teilen sich deine Vorräte.')}</p>${chainHTML(Object.keys(building.out)[0])}</details><button class="text-button" data-action="resource" data-id="${Object.keys(building.out)[0]}">${tr('Vorrat und Bilanz ansehen')}</button>`;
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
      >${!done && !ready ? `<div class="lock-reason">${!regionOpen(state, t.region) ? tr('{0} erschließen.', regions[t.region].name) : tr('Vorher:') + ' ' + missing.map((id) => `<button class="text-button" data-action="technology" data-id="${id}">${research.find((t) => t.id === id).name}</button>`).join(' · ')}</div>` : ''}
    </div>
    <div class="research-action">
      ${done ? `<span class="done">${tr('{0} Erforscht', icon('check'))}</span>` : `<div class="cost-list">${costHTML(t.cost)}</div><button class="buy-button" data-action="research" data-id="${t.id}" ${ready && canPay(state, t.cost) ? '' : 'disabled'}>${tr('Erforschen')}</button>`}
    </div>
  </article>`;
}

function researchView() {
  const list = research.filter((t) =>
    selectedTechnology
      ? t.id === selectedTechnology
      : researchFilter === 'all' ||
        (researchFilter === 'done' ? state.tech.includes(t.id) : researchReady(state, t)),
  );
  return /* HTML */ `<div class="section-title" style="margin-top:0">
      <h2>
        ${selectedTechnology ? tr('Ausgewählte Forschung') : researchFilter === 'done' ? tr('Erforschtes Wissen') : tr('Verfügbare Forschung')}
      </h2>
      <span>${tr('{0} / {1} erforscht', state.tech.length, research.length)}</span>
    </div>
    ${selectedTechnology ? `<button class="text-button" data-action="research-list">${tr('Alle verfügbaren Forschungen ansehen')}</button>` : ''}
    <div class="research-list">
      ${list.length ? list.map(renderTechnology).join('') : `<div class="empty">${tr('Hier gibt es gerade keine Forschung. Neue Regionen eröffnen weitere Möglichkeiten.')}</div>`}
    </div>
    ${selectedTechnology ? `<p class="balance-note">${tr('Vorräte fehlen? Klicke auf eine Kostenangabe, um ihre Herstellung oder Sammelaktion zu öffnen. Forschungskosten zahlst du einmalig.')}</p>` : ''}`;
}
function renderRegion(r, i) {
  const open = regionOpen(state, i),
    done = state.stage >= r.finish;
  return /* HTML */ `<article class="region ${open ? '' : 'locked'}" id="region-${i}">
    <div class="region-status">${icon(done ? 'check' : open ? 'map' : 'lock')}</div>
    <div>
      <div class="region-heading">
        <h3>${r.name}</h3>
        <span class="badge"
          >${done ? tr('Wiederbelebt') : open ? tr('Erschlossen') : tr('Unentdeckt')}</span
        >
      </div>
      <p>${r.desc}</p>
      <div class="unlocks">${r.unlocks}</div>
      ${open ? `<button class="text-button" data-action="region-build" data-id="${i}">${tr('Gebäude ansehen {0}', icon('arrow'))}</button>` : `<p class="lock-reason">${tr('Nach Projekt {0}: {1}', r.stage, projects[r.stage - 1].name)}</p>`}
    </div>
  </article>`;
}

function worldView() {
  return (
    worldCard() +
    `<div class="region-grid">${regions.map(renderRegion).join('')}</div><div class="section-title"><h2>${tr('Der Weg zurück ins Leben.')}</h2><span>${tr('{0} von {1} Projekten', state.stage, projects.length)}</span></div><div class="panel project-history">${projects.map((p, i) => `<div class="history-row"><span>${i < state.stage ? '✓' : String(i + 1).padStart(2, '0')}</span><div><h3>${p.name} ${i === state.stage ? tr('· Dein aktuelles Ziel') : ''}</h3><p>${p.desc}</p><small>${regions[p.region].name} · ${i < state.stage ? tr('Abgeschlossen') : i === state.stage ? tr('Jetzt verfügbar') : tr('Späteres Projekt')}</small>${i >= state.stage ? `<div class="cost-list">${costHTML(p.cost)}</div>` : ''}</div></div>`).join('')}</div>`
  );
}
function chainHTML(k, depth = 0, seen = new Set()) {
  if (depth > 5 || seen.has(k)) return '';
  const next = seen;
  next.add(k);
  const preferred = preferredProducer(state, k, report);
  if (!preferred) return '';
  const inputs = Object.keys(preferred.input);
  return `${inputs
    .map((input) => chainHTML(input, depth + 1, next))
    .filter(Boolean)
    .join(
      '',
    )}<div class="chain-row"><div class="chain-heading"><button class="text-button" data-action="building" data-id="${preferred.id}">${preferred.name}</button><span>${!unlocked(state, preferred) && !state.b[preferred.id] ? lockReason(preferred) : buildingStatus(state, preferred, report).text}</span></div><div class="chain">${inputs.length ? inputs.map((input) => resourceButton(input, preferred.input[input], 'chain-node')).join('<span class="chain-arrow">+</span>') : `<span class="muted">${tr('Natürliche Quelle')}</span>`}<span class="chain-arrow">→</span>${resourceButton(k, preferred.out[k] * multiplier(state, preferred), 'chain-node')}<small>${tr('pro Gebäude / Sekunde')}</small></div></div>`;
}
function resourceView() {
  const k = selectedResource,
    r = resources[k],
    cap = capacity(state, k),
    producers = buildings.filter((b) => b.out[k]),
    availableProducers = producers.filter((b) => unlocked(state, b) || state.b[b.id]),
    laterProducers = producers.filter((b) => !unlocked(state, b) && !state.b[b.id]),
    consumers = buildings.filter((b) => b.input[k] && (unlocked(state, b) || state.b[b.id])),
    pinned = state.pins.includes(k);
  return /* HTML */ `<section class="resource-summary">
      <div class="resource-detail-head">
        <div class="stock-total">
          ${icon(k)}<strong>${formatNumber(state.r[k])}</strong
          ><span>${tr('von {0} im Lager', formatNumber(cap))}</span>
        </div>
        <button class="quiet" data-action="pin" data-id="${k}" aria-pressed="${pinned}">
          ${icon('pin')}${pinned ? tr('Gemerkt') : tr('Merken')}
        </button>
      </div>
      <div class="resource-quick-balance">
        <span
          >${tr('Erzeugung')} <strong>+${formatDecimal(report.generation[k] || 0)}/s</strong></span
        ><span
          >${tr('Bilanz')}
          <strong class="${report.net[k] < -0.005 ? 'negative' : ''}"
            >${formatSigned(report.net[k])}/s</strong
          ></span
        >
      </div>
    </section>
    ${['water', 'scrap', 'seed', 'wood'].includes(k) && unlocked(state, r) ? `<button class="gather-button single-gather" data-action="gather" data-id="${k}">${tr('{0}{1} sammeln', icon(k), r.name)} <span>+${k === 'seed' ? 1 : 3}</span></button>` : ''}
    <div class="section-title">
      <h2>${tr('Herstellen')}</h2>
      <span>${tr('{0} jetzt verfügbar', availableProducers.length)}</span>
    </div>
    <div class="building-list">
      ${availableProducers.length ? availableProducers.map(renderBuilding).join('') : `<p>${tr('Die Herstellung muss noch freigeschaltet werden. Öffne die späteren Möglichkeiten für die Voraussetzung.')}</p>`}
    </div>
    <details class="disclosure-section resource-balance" data-disclosure="balance-${k}">
      <summary>
        ${tr('Bilanz und Versorgung')}<span>${tr('Verbrauch, Engpässe und Volllast')}</span>
      </summary>
      <dl class="resource-metrics">
        <div>
          <dt>${tr('Erzeugung')}</dt>
          <dd>+${formatDecimal(report.generation[k] || 0)}<small>/s</small></dd>
        </div>
        <div>
          <dt>${tr('Verbrauch')}</dt>
          <dd>−${formatDecimal(report.consumption[k] || 0)}<small>/s</small></dd>
        </div>
        <div>
          <dt>${tr('Bilanz')}</dt>
          <dd class="${report.net[k] < -0.005 ? 'negative' : ''}">
            ${formatSigned(report.net[k])}<small>/s</small>
          </dd>
        </div>
        <div>
          <dt>${tr('Bei Volllast')}</dt>
          <dd class="${planned.net[k] < -0.005 ? 'negative' : ''}">
            ${formatSigned(planned.net[k])}<small>/s</small>
          </dd>
        </div>
      </dl>
      <p class="balance-note">
        ${tr('{0} Volllast zeigt den Bedarf, wenn alle gebauten Betriebe arbeiten.', unlocked(state, r) ? resourceMessage(state, k, report, planned) || (report.net[k] > 0 ? tr('{0} in etwa {1} voll.', tr('Bei aktuellem Nettofluss'), formatDuration((cap - state.r[k]) / report.net[k])) : report.net[k] < 0 ? tr('{0} in etwa {1} aufgebraucht.', tr('Bei aktuellem Nettofluss'), formatDuration(state.r[k] / -report.net[k])) : tr('Erzeugung und Verbrauch sind aktuell ausgeglichen.')) : lockReason(r))}
      </p>
    </details>
    ${laterProducers.length ? `<details class="disclosure-section" data-disclosure="later-${k}"><summary>${tr('Spätere Möglichkeiten')} <span>${tr('{0} noch gesperrt', laterProducers.length)}</span></summary>${laterProducers.map(renderBuilding).join('')}</details>` : ''}
    ${consumers.length ? `<details class="disclosure-section" data-disclosure="consumers-${k}"><summary>${tr('Wird hier verbraucht')} <span>${consumers.length} ${consumers.length === 1 ? tr('Gebäudetyp') : tr('Gebäudetypen')}</span></summary><div class="building-list">${consumers.map(renderBuilding).join('')}</div></details>` : ''}
    <details class="disclosure-section" data-disclosure="chain-${k}">
      <summary>
        ${tr('Produktionskette ansehen')} <span>${tr('Woher kommen die Zutaten?')}</span>
      </summary>
      <p>
        ${tr('Ein möglicher Produktionsweg mit deinem aktuellen Betriebszustand. Klicke auf ein Gebäude, um es zu bauen oder fortzusetzen, oder auf eine Zutat für ihren Vorrat.')}
      </p>
      ${chainHTML(k)}
    </details>
    <section class="storage-section">
      <div class="storage-panel">
        <div>
          <h2>
            ${tr('{0}-Lager', r.name)} <small>${tr('Stufe {0}', state.stores[k] || 0)}</small>
          </h2>
          <p>${tr('Kapazität verdoppeln: {0} → {1}.', formatNumber(cap), formatNumber(cap * 2))}</p>
          <div class="cost-list">${costHTML(storageCost(state, k))}</div>
        </div>
        <button
          class="buy-button"
          data-action="storage"
          data-id="${k}"
          ${unlocked(state, r) && canPay(state, storageCost(state, k)) && (state.stores[k] || 0) < 30 ? '' : 'disabled'}
        >
          ${tr('Lager verdoppeln')}
        </button>
      </div>
    </section>`;
}

function journalView() {
  return /* HTML */ `<article class="journal-entry">
      <small>${tr('DER ANFANG')}</small>
      <h2>${tr('Wir sind angekommen.')}</h2>
      <p>
        ${tr('Eine alte Pumpstation, trockener Boden und viel zu viel Stille. Aber die Sonne scheint noch. Und irgendwo unter dem Staub wartet ein Samenkorn.')}
      </p>
    </article>
    ${projects
      .slice(0, state.stage)
      .map(
        (p, i) =>
          `<article class="journal-entry"><small>${tr('PROJEKT {0} · {1}', String(i + 1).padStart(2, '0'), regions[p.region].name.toUpperCase())}</small><h2>${p.name}</h2><p>${p.reward}</p></article>`,
      )
      .reverse()
      .join(
        '',
      )}${!state.stage ? `<div class="empty">${tr('Mit jedem abgeschlossenen Projekt wächst die Geschichte deiner Welt.')}</div>` : ''}`;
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
                    `<button class="resource-row ${view === 'resource' && selectedResource === k ? 'active' : ''}" data-action="resource" data-id="${k}" aria-label="${tr('{0}: {1}, {2} pro Sekunde', resources[k].name, formatNumber(state.r[k]), formatSigned(report.net[k]))}">${icon(k, 'resource-symbol')}<span class="resource-name">${resources[k].name}</span><strong class="resource-number">${formatCompact(state.r[k])}</strong><span class="resource-cap">${tr('{0} % voll', Math.floor((state.r[k] / capacity(state, k)) * 100))}</span><span class="resource-net ${report.net[k] < -0.005 ? 'negative' : ''}">${formatSigned(report.net[k])}/s</span></button>`,
                )
                .join('')
          : '';
      })
      .join('') ||
    `<p class="muted">${tr('Keine Ressource gefunden. Versuche einen anderen Namen.')}</p>`;
  const pins = state.pins.filter((k) => visible.includes(k));
  $('#pinned').innerHTML = pins.length
    ? `<span class="pin-label">${tr('Gemerkt')}</span>` +
      pins
        .map(
          (k) =>
            `<button class="pin-card" data-action="resource" data-id="${k}">${icon(k)}<span>${resources[k].name}</span><strong>${formatCompact(state.r[k])}</strong></button>`,
        )
        .join('')
    : '';
}

function renderProject() {
  if (networkOpen(state)) {
    $('#goal-summary').innerHTML =
      `<span class="goal-label">${tr('Nächstes Kapitel')}</span><strong>${tr('Eine Welt wächst weiter')}</strong><span class="goal-progress">${tr('Basen: {0} / 2', Object.keys(state.network.bases).length)}</span>${icon('chevron')}`;
    $('#active-project').innerHTML =
      `<article class="project"><p>${tr('Deine Heimat ist aufgebaut. Entdecke neue Standorte und richte automatische Lieferungen ein.')}</p><button class="primary" data-view="network">${tr('Versorgungsnetz öffnen')}</button></article>`;
    return;
  }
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
    `<span class="goal-label">${p ? tr('Nächstes Projekt') : tr('Geschafft')}</span><strong>${p ? p.name : tr('Alle Regionen leben wieder')}</strong><span class="goal-progress">${p ? tr('Vorräte {0} % · {1}/14', percent, state.stage + 1) : tr('14/14 abgeschlossen')}</span>${icon('chevron')}`;
  $('#active-project').innerHTML =
    `<article class="project"><div class="project-description"><p>${p ? p.desc : tr('Du hast alle sieben Regionen wiederbelebt. Deine Produktion kann weiterwachsen.')}</p><p class="reward">${p ? p.reward : tr('Das Archiv bewahrt Saatgut und Wissen für die Zukunft.')}</p>${needed ? `<button class="text-button" data-action="technology" data-id="${p.requires}">${tr('{0} Forschung: {1}', icon('lock'), research.find((t) => t.id === p.requires).name)}</button>` : ''}</div><div class="project-requirements"><div class="project-costs">${
      p
        ? Object.entries(p.cost)
            .map(
              ([k, v]) =>
                `<button class="project-resource" data-action="resource" data-id="${k}"><span>${icon(k)}${resources[k].name}</span><b>${formatCompact(Math.min(v, state.r[k]))} / ${formatCompact(v)}${v > capacity(state, k) ? ' ' + tr('· Lager zu klein') : ''}</b><div class="meter"><i style="width:${Math.min(100, (state.r[k] / v) * 100)}%"></i></div></button>`,
            )
            .join('')
        : ''
    }</div><div class="project-action"><span class="eta">${p ? (wait.kind === 'ready' ? tr('Vorräte vollständig') : wait.kind === 'storage' ? tr('Lager erweitern:') + ' ' + resources[wait.resource].name : wait.kind === 'production' ? tr('Nachschub fehlt:') + ' ' + resources[wait.resource].name : tr('Noch ca.') + ' ' + formatDuration(wait.seconds) + ' ' + tr('bei aktuellem Fluss')) : ''}</span><button class="primary" data-action="restore" ${p && !needed && canPay(state, p.cost) ? '' : 'disabled'}>${p ? tr('Projekt abschließen') : tr('Abgeschlossen')}</button></div></div></article>`;
}

function render(forceContent = false) {
  if (isRendering) return;
  isRendering = true;
  try {
    report = productionReport(state);
    planned = plannedRates(state);
    const disclosures = all('details[open][data-disclosure]').map((e) => e.dataset.disclosure);
    const focus = document.activeElement,
      buildingFocus = focus?.dataset.building,
      disclosureFocus =
        focus?.tagName === 'SUMMARY' ? focus.parentElement.dataset.disclosure : null,
      viewFocus = focus?.dataset.view,
      marker = focus?.dataset.action
        ? {
            action: focus.dataset.action,
            id: focus.dataset.id,
            building: focus.dataset.buildingId,
            mode: focus.dataset.mode,
            resource: focus.dataset.resource,
          }
        : null,
      where = focus?.closest('#tutorial')
        ? '#tutorial'
        : focus?.closest('#content')
          ? '#content'
          : focus?.closest('#resource-list')
            ? '#resource-list'
            : focus?.closest('#active-project')
              ? '#active-project'
              : focus?.closest('#pinned')
                ? '#pinned'
                : null;
    const titles = {
      overview: [
        tr('Dein Außenposten'),
        tr('Hier siehst du, was läuft und was als Nächstes ansteht.'),
      ],
      building: [
        buildings.find((b) => b.id === selectedBuilding).name,
        tr('Bauen und die laufende Versorgung verstehen.'),
      ],
      production: [
        tr('Produktion'),
        tr(
          productionMode === 'resources'
            ? 'Rohstoff wählen. Passende Betriebe bauen.'
            : 'Gebäude bauen, Nachschub planen und Engpässe beheben.',
        ),
      ],
      research: [tr('Forschung'), tr('Neue Möglichkeiten für deinen Wiederaufbau.')],
      world: [tr('Deine Welt'), tr('Sieben Regionen, die nach und nach wieder aufleben.')],
      resource: [resources[selectedResource].name, tr('Vorrat, Herstellung und Verbrauch.')],
      network: [tr('Versorgungsnetz'), tr('Neue Basen gründen. Gemeinsam weiterbauen.')],
      journal: [tr('Tagebuch'), tr('Die Fortschritte deines Wiederaufbaus.')],
    };
    document.body.dataset.view = view;
    $('#page-title').textContent = titles[view][0];
    $('#page-subtitle').textContent = titles[view][1];
    all('.navigation [data-view]').forEach((b) =>
      b.classList.toggle(
        'selected',
        b.dataset.view === view ||
          (['resource', 'building'].includes(view) && b.dataset.view === 'production'),
      ),
    );
    $('#building-count').textContent = Object.values(state.b).reduce((a, b) => a + b, 0);
    $('#research-count').textContent = state.tech.length + '/' + research.length;
    $('#region-count').textContent = regions.filter((r, i) => regionOpen(state, i)).length + '/7';
    renderProductionNavigation();
    $('#production-toolbar').hidden = view !== 'production' || productionMode !== 'buildings';
    $('#quantity-toolbar').hidden = !(
      ['resource', 'building'].includes(view) ||
      (view === 'production' && productionMode === 'buildings')
    );
    $('#research-toolbar').hidden = view !== 'research';
    all('[data-research-filter]').forEach((b) =>
      b.classList.toggle(
        'selected',
        !selectedTechnology && b.dataset.researchFilter === researchFilter,
      ),
    );
    $('#pinned').hidden = ['production', 'resource', 'building', 'network'].includes(view);
    renderTutorial();
    renderResources();
    renderProject();
    if (
      forceContent ||
      view !== 'network' ||
      (!document.querySelector('#content details[open] .route-form') &&
        !document.querySelector('#base-resource-picker:focus'))
    )
      $('#content').innerHTML = {
        overview,
        network: () => networkView(state, selectedBase, baseProduction),
        production: productionView,
        building: buildingView,
        research: researchView,
        world: worldView,
        resource: resourceView,
        journal: journalView,
      }[view]();
    else if (
      document.querySelector('#base-resource-picker:focus') &&
      !document.querySelector('#content details[open] .route-form')
    ) {
      // Keep the native picker mounted while live local stocks and buy buttons update.
      const next = document.createElement('template');
      next.innerHTML = networkView(state, selectedBase, baseProduction);
      $('#base-production-content').innerHTML = next.content.querySelector(
        '#base-production-content',
      ).innerHTML;
    }
    all('details[data-disclosure]').forEach((e) => {
      e.open = disclosures.includes(e.dataset.disclosure);
    });
    $('#playtime').textContent = tr('Aktive Weltzeit:') + ' ' + formatDuration(state.elapsed);
    if (disclosureFocus) {
      all('details[data-disclosure]')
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
        (e) =>
          e.dataset.action === marker.action &&
          e.dataset.id === marker.id &&
          e.dataset.buildingId === marker.building &&
          e.dataset.mode === marker.mode &&
          e.dataset.resource === marker.resource,
      );
      if (same && !same.disabled) same.focus({ preventScroll: true });
    }
    if (buildingFocus) {
      all('[data-building]')
        .find((e) => e.dataset.building === buildingFocus)
        ?.focus({ preventScroll: true });
    }
  } finally {
    isRendering = false;
  }
}
function changeView(next) {
  view = next;
  render(true);
}
function scrollContent() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function route(action, id) {
  if (action === 'production-mode' && ['resources', 'buildings'].includes(id)) {
    productionMode = id;
    changeView('production');
    scrollContent();
    return true;
  }
  if (action === 'clear-catalog') {
    catalogSearch = '';
    $('#catalog-search').value = '';
    render();
    $('#catalog-search').focus();
    return true;
  }
  if (action === 'base-section' && ['production', 'routes', 'upgrades'].includes(id)) {
    const heading = $('#network-' + id);
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
    return true;
  }
  if (action === 'network') {
    changeView('network');
    scrollContent();
    return true;
  }
  if (action === 'goal') {
    $('#goal-drawer').open = true;
    $('#goal-drawer').scrollIntoView({ block: 'start' });
    return true;
  }
  if (action === 'building') {
    selectedBuilding = id;
    quantity = 1;
    all('[data-quantity]').forEach((b) =>
      b.classList.toggle('selected', b.dataset.quantity === '1'),
    );
    changeView('building');
    const target = $('#content .building');
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
    target.focus({ preventScroll: true });
    return true;
  }
  if (action === 'research-list') {
    selectedTechnology = null;
    researchFilter = 'next';
    all('[data-research-filter]').forEach((b) =>
      b.classList.toggle('selected', b.dataset.researchFilter === 'next'),
    );
    changeView('research');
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
    scrollContent();
    return true;
  }
  if (action === 'region') {
    changeView('world');
    $('#region-' + id)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    return true;
  }
  if (action === 'region-build') {
    productionMode = 'buildings';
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
    selectedTechnology = id;
    all('[data-research-filter]').forEach((b) => b.classList.toggle('selected', false));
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
function renderLanguageFilters() {
  $('#group-filter').innerHTML =
    `<option value="all">${tr('Alle Produktionszweige')}</option>` +
    Object.entries(groups)
      .map(([id, name]) => `<option value="${id}">${name}</option>`)
      .join('');
  $('#region-filter').innerHTML =
    `<option value="all">${tr('Alle Regionen')}</option>` +
    regions.map((r, i) => `<option value="${i}">${r.name}</option>`).join('');
  $('#group-filter').value = filters.group;
  $('#region-filter').value = filters.region;
}
renderLanguageFilters();
$('#language-select').addEventListener('change', (event) => {
  if (!setLanguage(event.target.value)) return;
  let persisted = true;
  try {
    localStorage.setItem(LANGUAGE_KEY, getLanguage());
  } catch {
    persisted = false;
  }
  translateShell();
  renderLanguageFilters();
  $('#save-state').textContent = tr(
    saveBlocked ? 'Speichern nicht verfügbar' : 'Lokal gespeichert',
  );
  if (saveMessage) showSaveMessage(saveMessage);
  // Old notices may contain sentences and names from the previous language.
  clearTimeout(toastTimer);
  $('#toast').classList.remove('show');
  render(true);
  if ($('#command-dialog').open) renderSearch();
  if (!persisted) toast(tr('Die Sprachwahl gilt nur für diese Sitzung.'));
});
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
  const id = state.network.bases[selectedBase] ? selectedBase : Object.keys(state.network.bases)[0];
  if (view === 'network' && id) {
    baseProduction[id] = { mode: 'resources', resource: null };
    render(true);
    route('base-section', 'production');
  } else route('production-mode', 'resources');
};
$('#resource-picker').onchange = (event) => route('resource', event.target.value);
$('#catalog-search').oninput = (event) => {
  catalogSearch = event.target.value.trim();
  render();
};
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action],button');
  if (!target || target.disabled) return;
  if (target.dataset.help) {
    $('#settings').showModal();
    return;
  }
  if (target.dataset.view) {
    if (target.dataset.productionMode) productionMode = target.dataset.productionMode;
    if (target.dataset.view === 'research') selectedTechnology = null;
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
    selectedTechnology = null;
    researchFilter = target.dataset.researchFilter;
    all('[data-research-filter]').forEach((b) => b.classList.toggle('selected', b === target));
    render();
    return;
  }
  const action = target.dataset.action,
    id = target.dataset.id;
  if (!action) return;
  if (action.startsWith('tutorial-')) {
    setTutorialMode(
      action === 'tutorial-start' ? 'active' : action === 'tutorial-done' ? 'completed' : 'skipped',
    );
    if ($('#settings').open) $('#settings').close();
    render();
    if (tutorialMode === 'active') $('#tutorial').scrollIntoView({ block: 'start' });
    else {
      $('#page-title').setAttribute('tabindex', '-1');
      $('#page-title').focus({ preventScroll: true });
    }
    return;
  }
  if (route(action, id)) {
    if ($('#command-dialog').open) $('#command-dialog').close();
    return;
  }
  if (action === 'base-production-mode' || action === 'base-resource') {
    if (!state.network.bases[id]) return;
    const selection = (baseProduction[id] ||= { mode: 'resources', resource: null });
    if (action === 'base-production-mode') {
      selection.mode = target.dataset.mode === 'buildings' ? 'buildings' : 'resources';
      selection.resource = null;
    } else if (resources[target.dataset.resource]) {
      selection.mode = 'resources';
      selection.resource = target.dataset.resource;
    }
    render(true);
    route('base-section', 'production');
    return;
  }
  if (action === 'select-base') {
    selectedBase = id;
    render(true);
    return;
  }
  syncClock();
  if (
    [
      'found-base',
      'settle-base',
      'upgrade-transport',
      'upgrade-depot',
      'build-local',
      'pause-local',
      'pause-route',
    ].includes(action)
  ) {
    let ok = false;
    if (action === 'found-base') {
      ok = foundBase(state, id);
      if (ok) selectedBase = id;
    } else if (action === 'pause-route') {
      const r = state.network.routes.find((r) => r.id === Number(id));
      if (r) {
        r.enabled = !r.enabled;
        ok = true;
      }
    } else
      ok = networkAction(
        state,
        {
          'settle-base': 'settle',
          'upgrade-transport': 'transport',
          'upgrade-depot': 'depot',
          'build-local': 'build',
          'pause-local': 'toggle',
        }[action],
        id,
        target.dataset.buildingId,
        act,
      );
    if (ok) {
      save();
      render(true);
    } else toast(tr('Aktion noch nicht möglich. Prüfe Vorräte und Voraussetzungen.'));
    return;
  }
  const previous = state.stage;
  if (
    act(state, action, id, action === 'build' ? Number(target.dataset.count) || quantity : quantity)
  ) {
    if (action === 'restore') toast(projects[previous].reward);
    else if (action === 'research')
      toast(tr('Erforscht:') + ' ' + research.find((t) => t.id === id).name);
    else if (action === 'storage')
      toast(
        id ? tr('{0}-Lager verdoppelt.', resources[id].name) : tr('Alle Lager um 70 % erweitert.'),
      );
    render();
    save();
    if (tutorialMode === 'active' && ['build', 'research', 'restore'].includes(action)) {
      $('#tutorial').scrollIntoView({ block: 'start', behavior: 'instant' });
      $('#tutorial .primary')?.focus({ preventScroll: true });
    }
  }
});
document.addEventListener('change', (event) => {
  if (event.target.id !== 'base-resource-picker') return;
  const id = event.target.dataset.base;
  if (!state.network.bases[id] || !resources[event.target.value]) return;
  baseProduction[id] = { mode: 'resources', resource: event.target.value };
  render(true);
  $('#base-resource-picker')?.focus({ preventScroll: true });
});
document.addEventListener('submit', (event) => {
  const form = event.target.closest('.route-form');
  if (!form) return;
  event.preventDefault();
  const values = new FormData(form);
  syncClock();
  const ok = configureRoute(state, {
    id: form.dataset.routeForm === 'new' ? null : Number(form.dataset.routeForm),
    base: form.dataset.base,
    direction: values.get('direction'),
    resource: values.get('resource'),
    reserve: Number(values.get('reserve')),
    target: Number(values.get('target')),
  });
  if (ok) {
    document.activeElement.blur();
    save();
    render(true);
    toast(tr('Route gespeichert.'));
  } else
    toast(tr('Route konnte nicht gespeichert werden. Prüfe Vorräte, Werte und laufende Fracht.'));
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
try {
  $('#export-backup').hidden = !localStorage.getItem('morgenland.backup.before-expansion');
} catch {}
$('#export-backup').onclick = () => {
  try {
    const raw = localStorage.getItem('morgenland.backup.before-expansion');
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'morgenland-vor-aussenposten.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast(tr('Sicherung konnte nicht gelesen werden.'));
  }
};
$('#import').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 200000) throw Error();
    const next = parseSave(await file.text());
    if (!confirm(tr('Den aktuellen Spielstand durch diese Datei ersetzen?'))) return;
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
    toast(tr('Deine Welt ist wieder da.'));
  } catch {
    toast(tr('Diese Datei enthält keinen gültigen Morgenland-Spielstand.'));
  } finally {
    e.target.value = '';
  }
};
$('#reset').onclick = () => {
  if (
    !confirm(
      tr(
        'Wirklich neu anfangen? Dein aktueller Fortschritt wird ersetzt. Sichere ihn vorher als Datei.',
      ),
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
  toast(tr('Ein neuer Anfang.'));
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
const searchCatalog = () => [
  {
    id: '',
    action: 'network',
    name: tr('Versorgungsnetz'),
    type: tr('Basen und Transporte'),
    hint: () => tr('Weitere Siedlungen aufbauen'),
    icon: 'map',
  },
  ...Object.entries(resources).map(([id, r]) => ({
    id,
    action: 'resource',
    name: r.name,
    type: tr('Ressource'),
    hint: () => (unlocked(state, r) ? tr('Vorrat und Produktion') : lockReason(r)),
    icon: id,
  })),
  ...buildings.map((b) => ({
    id: b.id,
    action: 'building',
    name: b.name,
    type: tr('Gebäude'),
    hint: () => regions[b.region].name,
    icon: Object.keys(b.out)[0],
  })),
  ...research.map((t) => ({
    id: t.id,
    action: 'technology',
    name: t.name,
    type: tr('Forschung'),
    searchText:
      t.desc +
      (t.id === 'power'
        ? ' ' + tr('Solarenergie')
        : t.id === 'ecology'
          ? ' ' + tr('Pflanzenkunde')
          : ''),
    hint: () => (state.tech.includes(t.id) ? tr('Bereits erforscht') : regions[t.region].name),
    icon: 'knowledge',
  })),
  ...regions.map((r, id) => ({
    id: String(id),
    action: 'region',
    name: r.name,
    type: tr('Region'),
    hint: () => (regionOpen(state, id) ? tr('Erschlossen') : tr('Noch unentdeckt')),
    icon: 'map',
  })),
];
function renderSearch() {
  const query = $('#command-input').value.trim().toLowerCase();
  const results = searchCatalog()
    .filter((item) =>
      query
        ? (item.name + ' ' + (item.searchText || '')).toLowerCase().includes(query)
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
    : `<p class="search-empty">${tr('Nichts gefunden. Versuche zum Beispiel „Wasser“, „Stahl“ oder „Solar“.')}</p>`;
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
$('#save-state').textContent = tr(saveBlocked ? 'Speichern nicht verfügbar' : 'Lokal gespeichert');
render();
