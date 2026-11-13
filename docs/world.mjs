import { tr } from './i18n.mjs';
import { regions, regionOpen } from './engine.mjs';
// A schematic route: geometry encodes unlock order, rather than illustrating scenery.
export function mapSVG(s) {
  return `<svg viewBox="0 0 1000 112" role="group" aria-label="${tr('Verbindungen zwischen den sieben Regionen')}"><path d="M65 37H935" stroke="#d0d8c9" stroke-width="2" fill="none"/>${regions
    .map((r, i) => {
      const open = regionOpen(s, i),
        done = s.stage >= r.finish,
        x = 65 + i * 145;
      return `<g role="button" tabindex="0" data-action="region" data-id="${i}" aria-label="${r.name}: ${open ? tr('erschlossen') : tr('unentdeckt')}" style="cursor:pointer"><circle cx="${x}" cy="37" r="16" fill="${done ? '#286348' : open ? '#e1ecd9' : '#f8f7f3'}" stroke="${open ? '#286348' : '#bcc8b4'}" stroke-width="1.5"/>${done ? `<path d="m${x - 6} 37 4 4 8-9" fill="none" stroke="white" stroke-width="1.7"/>` : `<text x="${x}" y="42" text-anchor="middle" fill="${open ? '#286348' : '#5f6b62'}" font-size="13" font-family="system-ui">${i + 1}</text>`}<text x="${x}" y="77" text-anchor="middle" fill="#26332c" font-size="13" font-family="system-ui">${r.short}</text><text x="${x}" y="98" text-anchor="middle" fill="#5f6b62" font-size="11" font-family="system-ui">${done ? tr('Wiederbelebt') : open ? tr('Erschlossen') : tr('Unentdeckt')}</text></g>`;
    })
    .join('')}</svg>`;
}
