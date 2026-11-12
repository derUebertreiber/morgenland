import {
  buildings,
  research,
  projects,
  resources,
  regionOpen,
  unlocked,
  capacity,
  productionReport,
  canPay,
} from './engine.mjs';

export const TUTORIAL_KEY = 'morgenland.tutorial.v1';

export function initialTutorialMode(savedMode, hasExistingSave) {
  if (['offer', 'active', 'skipped', 'completed'].includes(savedMode)) return savedMode;
  return hasExistingSave ? 'skipped' : 'offer';
}

export function buildingStatus(state, building, report) {
  if (!state.b[building.id]) return { kind: 'missing', text: 'Noch nicht gebaut' };
  if (state.paused.includes(building.id)) return { kind: 'paused', text: 'Pausiert' };
  const status = report.status[building.id];
  if (status?.reason === 'input')
    return {
      kind: 'input',
      resource: status.resource,
      text: `${resources[status.resource].name} fehlt · ${Math.round(status.efficiency * 100)} %`,
    };
  if (status?.reason === 'full') return { kind: 'full', text: 'Ausgabelager voll' };
  return { kind: 'running', text: `Läuft · ${Math.round((status?.efficiency ?? 1) * 100)} %` };
}

export function preferredProducer(state, resource, report) {
  const options = buildings.filter((b) => b.out[resource]);
  return (
    options.find((b) => state.b[b.id] && buildingStatus(state, b, report).kind === 'running') ||
    options.find((b) => state.b[b.id] && !state.paused.includes(b.id)) ||
    options.find((b) => state.b[b.id]) ||
    options.find((b) => unlocked(state, b)) ||
    options[0]
  );
}

function buildingStep(building, text, title = `Baue ${building.name}`) {
  return { title, text, action: 'building', id: building.id, label: `${building.name} ansehen` };
}

export function firstMissingResearch(state, id) {
  const target = research.find((t) => t.id === id);
  const previous = target.requires.find((key) => !state.tech.includes(key));
  return previous ? firstMissingResearch(state, previous) : target;
}

// Follow a stopped supply chain back to a concrete producer, without changing the save.
export function supplyStep(state, resource, report, seen = new Set()) {
  if (seen.has(resource)) return null;
  seen.add(resource);
  const producer = preferredProducer(state, resource, report);
  if (!producer) return null;
  if (!regionOpen(state, producer.region))
    return {
      title: `${resources[resource].name} erschließen`,
      text: 'Dafür brauchst du eine weitere Region.',
      action: 'region',
      id: String(producer.region),
      label: 'Region ansehen',
    };
  if (!unlocked(state, producer)) {
    const technology = firstMissingResearch(state, producer.tech);
    return {
      title: technology.name,
      text: technology.desc,
      action: 'technology',
      id: technology.id,
      label: 'Forschung ansehen',
    };
  }
  const status = buildingStatus(state, producer, report);
  if (status.kind === 'paused')
    return buildingStep(
      producer,
      `${producer.name} ist pausiert. Setze den Betrieb fort, damit wieder ${resources[resource].name} entsteht.`,
      `${producer.name} fortsetzen`,
    );
  if (status.kind === 'input') {
    const upstream = supplyStep(state, status.resource, report, seen);
    if (upstream) return upstream;
  }
  if (status.kind === 'missing')
    return buildingStep(
      producer,
      `${producer.name} stellt ${resources[resource].name} her. Forschung schaltet ein Gebäude frei; gebaut wird es anschließend hier.`,
    );
  return buildingStep(
    producer,
    `Für mehr ${resources[resource].name} brauchst du ausreichend Eingaben und zusätzliche Produktion. Prüfe den Betriebszustand und die Zutaten.`,
    `${resources[resource].name}: Versorgung verbessern`,
  );
}

function costStep(state, cost, report) {
  for (const [resource, amount] of Object.entries(cost)) {
    if (amount > capacity(state, resource))
      return {
        title: 'Dein Lager braucht mehr Platz',
        text: `Erweitere das ${resources[resource].name}-Lager oder das Zentrallager.`,
        action: 'resource',
        id: resource,
        label: 'Lager ansehen',
      };
    if (state.r[resource] < amount && report.net[resource] <= 0) {
      return supplyStep(state, resource, report);
    }
  }
  return null;
}

export function nextStep(state, report = productionReport(state)) {
  if (!state.b.collector)
    return buildingStep(
      buildings.find((b) => b.id === 'collector'),
      'Sammle 15 Schrott. Ein Taukollektor bringt dir anschließend automatisch Wasser.',
      'Baue deinen ersten Taukollektor',
    );
  if (!state.b.scavenger)
    return buildingStep(
      buildings.find((b) => b.id === 'scavenger'),
      'Für 20 Schrott und 10 Wasser übernimmt ein Sammelposten das Schrottsammeln.',
      'Schrott automatisch sammeln',
    );
  const project = projects[state.stage];
  if (!project)
    return {
      title: 'Alle Regionen leben wieder',
      text: 'Du kannst dein Versorgungsnetz weiter ausbauen.',
      action: 'view',
      id: 'world',
      label: 'Deine Welt ansehen',
    };
  if (!state.tech.includes(project.requires)) {
    const technology = firstMissingResearch(state, project.requires);
    return (
      costStep(state, technology.cost, report) || {
        title: technology.name,
        text: technology.desc,
        action: 'technology',
        id: technology.id,
        label: 'Forschung ansehen',
      }
    );
  }
  return (
    costStep(state, project.cost, report) || {
      title: project.name,
      text: canPay(state, project.cost)
        ? 'Alle Vorräte sind bereit. Schließe das Projekt ab, um deine Welt weiter aufzubauen.'
        : 'Deine Produktion arbeitet am Projekt. Fehlende Vorräte und ihre Herstellung findest du direkt im Projekt.',
      action: 'goal',
      id: '',
      label: 'Projekt ansehen',
    }
  );
}

export function resourceMessage(state, resource, report, planned) {
  const consumersBlocked = buildings.some(
    (b) =>
      state.b[b.id] &&
      !state.paused.includes(b.id) &&
      report.status[b.id]?.resource === resource &&
      report.status[b.id]?.reason === 'input',
  );
  if (consumersBlocked)
    return `Zu wenig ${resources[resource].name}: Ein Betrieb wird gebremst oder steht still. Prüfe unten die Herstellung und die Verbraucher.`;
  if (state.r[resource] >= capacity(state, resource) - 0.005)
    return 'Das Lager ist voll. Nutze die Vorräte oder erweitere das Lager; Produzenten warten solange.';
  if (state.r[resource] < 0.005 && !(report.generation[resource] > 0))
    return `Noch kein ${resources[resource].name} vorhanden. Baue einen Produzenten oder setze pausierte Betriebe fort.`;
  if (planned.net[resource] < -0.005)
    return 'Bei voller Auslastung reicht die Versorgung nicht aus. Baue die Herstellung aus oder pausiere einzelne Verbraucher.';
  return null;
}

export function tutorialSteps(state, report = productionReport(state)) {
  return [
    {
      title: 'Wasser automatisch gewinnen',
      done: !!state.b.collector,
      text: 'Sammle 15 Schrott und baue einen Taukollektor. Danach steigt dein Wasservorrat von selbst: +0,5 pro Sekunde.',
      action: 'building',
      id: 'collector',
      label: 'Zum Taukollektor',
    },
    {
      title: 'Schrott automatisch sammeln',
      done: !!state.b.scavenger,
      text: 'Baue einen Sammelposten für 20 Schrott und 10 Wasser. Die Baukosten zahlst du einmal; die Produktion läuft danach weiter.',
      action: 'building',
      id: 'scavenger',
      label: 'Zum Sammelposten',
    },
    {
      title: 'Forschen und Energie erzeugen',
      done: state.tech.includes('power') && !!state.b.solar,
      text: 'Erforsche „Die Kraft der Sonne“ und baue danach ein Solardach. Forschung schaltet es frei, baut es aber noch nicht.',
      action: state.tech.includes('power') ? 'building' : 'technology',
      id: state.tech.includes('power') ? 'solar' : 'power',
      label: state.tech.includes('power') ? 'Zum Solardach' : 'Zur Forschung',
    },
    {
      title: 'Den Flüsterwald öffnen',
      done: state.stage >= 1,
      text: 'Erforsche „Was Pflanzen brauchen“. Sammle dann 80 Wasser, 60 Schrott und 10 Saatgut und schließe „Wasser für das Tal“ ab. Projekte verbrauchen ihre Vorräte einmalig.',
      action: state.tech.includes('ecology') ? 'goal' : 'technology',
      id: state.tech.includes('ecology') ? '' : 'ecology',
      label: state.tech.includes('ecology') ? 'Zum Projekt' : 'Zur Forschung',
    },
    {
      title: 'Die erste Nahrungskette',
      done: !!state.b.greenhouse && (state.r.food > 0 || report.generation.food > 0),
      text: 'Dein erstes Gewächshaus kostet einmalig 50 Schrott, 35 Wasser und 10 Saatgut. Im Betrieb braucht es jede Sekunde 0,2 Wasser und 0,1 Energie und erzeugt ohne Forschungsboni 0,35 Nahrung. Fehlt eine Zutat, wird es langsamer oder hält an.',
      action: 'building',
      id: 'greenhouse',
      label: 'Zum Gewächshaus',
    },
  ];
}
