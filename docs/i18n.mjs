import { english } from './translations.mjs';

export const LANGUAGE_KEY = 'morgenland.language.v1';
export const supportedLanguages = ['de', 'en'];
let language = 'de';
export const getLanguage = () => language;
export const getLocale = () => (language === 'en' ? 'en-GB' : 'de-DE');

export function resolveLanguage(saved, preferred = []) {
  if (supportedLanguages.includes(saved)) return saved;
  for (const candidate of preferred) {
    const base = String(candidate).toLowerCase().split(/[-_]/)[0];
    if (supportedLanguages.includes(base)) return base;
  }
  return 'en';
}
export function setLanguage(value) {
  if (!supportedLanguages.includes(value)) return false;
  language = value;
  return true;
}
export function tr(message, ...values) {
  const template = language === 'en' ? (english[message] ?? message) : message;
  return template.replace(/\{(\d+)\}/g, (match, index) => values[index] ?? match);
}
export function localizeFields(object, fields) {
  for (const field of fields) {
    const source = object[field];
    if (typeof source !== 'string') continue;
    Object.defineProperty(object, field, {
      enumerable: true,
      get: () => tr(source),
    });
  }
}

// Capture only the original HTML shell, before live views are rendered. Updating
// existing text nodes preserves controls, event handlers, values and keyboard focus.
export function bindStaticTranslations(document) {
  const texts = [],
    attributes = [];
  const walker = document.createTreeWalker(document.documentElement, 4);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (
      node.parentElement.closest(
        'script, style, #language-select, #save-state, #page-title, #page-subtitle',
      )
    )
      continue;
    const message = node.textContent.replace(/\s+/g, ' ').trim();
    if (Object.hasOwn(english, message))
      texts.push([node, message, /^\s/.test(node.textContent), /\s$/.test(node.textContent)]);
  }
  for (const element of document.querySelectorAll(
    '[aria-label], [placeholder], [title], meta[name="description"]',
  )) {
    for (const attribute of ['aria-label', 'placeholder', 'title', 'content']) {
      const message = element.getAttribute(attribute);
      if (message && Object.hasOwn(english, message))
        attributes.push([element, attribute, message]);
    }
  }
  return () => {
    document.documentElement.lang = language;
    for (const [node, message, leading, trailing] of texts) {
      if (node.isConnected)
        node.textContent = (leading ? ' ' : '') + tr(message) + (trailing ? ' ' : '');
    }
    for (const [element, attribute, message] of attributes)
      element.setAttribute(attribute, tr(message));
  };
}
