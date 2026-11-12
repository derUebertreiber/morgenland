export const formatNumber = (n) => Math.floor(n + 1e-7).toLocaleString('de-DE'),
  formatCompact = (n) =>
    n >= 1000000
      ? (n / 1000000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio.'
      : n >= 10000
        ? (n / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + 'k'
        : formatNumber(n),
  formatDecimal = (n) =>
    (Math.abs(n) < 0.005 ? 0 : n).toLocaleString('de-DE', { maximumFractionDigits: 2 });
export const formatSigned = (n) => (n >= -0.005 ? '+' : '') + formatDecimal(n),
  formatDuration = (n) =>
    n < 60
      ? Math.ceil(n) + ' Sek.'
      : n < 3600
        ? Math.ceil(n / 60) + ' Min.'
        : (n / 3600).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Std.';
