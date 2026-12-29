export const formatWhen = (d: string): string =>
  new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** A date like 10 Dec 2026, in Nairobi time. Anything that is not a date gives an empty string instead of a strange word. */
export const formatDay = (d: string): string => {
  const t = Date.parse(d);
  return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi' });
};
