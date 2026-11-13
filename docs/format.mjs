import { getLocale, getLanguage, tr } from './i18n.mjs';
export const formatNumber = (n) => Math.floor(n + 1e-7).toLocaleString(getLocale()),
  formatCompact = (n) =>
    n >= 1000000
      ? (n / 1000000).toLocaleString(getLocale(), { maximumFractionDigits: 1 }) +
        (getLanguage() === 'de' ? ' ' : '') +
        tr('Mio.')
      : n >= 10000
        ? (n / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 1 }) + 'k'
        : formatNumber(n),
  formatDecimal = (n) =>
    (Math.abs(n) < 0.005 ? 0 : n).toLocaleString(getLocale(), { maximumFractionDigits: 2 });
export const formatSigned = (n) => (n >= -0.005 ? '+' : '') + formatDecimal(n),
  formatDuration = (n) =>
    n < 60
      ? Math.ceil(n) + ' ' + tr('Sek.')
      : n < 3600
        ? Math.ceil(n / 60) + ' ' + tr('Min.')
        : (n / 3600).toLocaleString(getLocale(), { maximumFractionDigits: 1 }) + ' ' + tr('Std.');
