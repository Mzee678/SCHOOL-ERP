/** Small pure helpers behind the administrator dashboard, kept apart from the screen so they can be tested on their own. */

export interface GrowthPoint { key: string; label: string; added: number; total: number }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NAIROBI_MS = 3 * 3600 * 1000;   // Nairobi is UTC+3 all year

const monthIndex = (t: number): number => {
  const d = new Date(t + NAIROBI_MS);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};

/**
 * How many were registered each month, and the running total, for the last `months` months up to now.
 * Anything registered before the first month still counts in the running total.
 */
export function growthSeries(dates: string[], now: Date = new Date(), months = 12): GrowthPoint[] {
  const at = dates.map((d) => Date.parse(d)).filter((n) => !Number.isNaN(n)).map(monthIndex);
  const current = monthIndex(now.getTime());
  const points: GrowthPoint[] = [];
  for (let m = current - (months - 1); m <= current; m++) {
    const year = Math.floor(m / 12);
    const month = m % 12;
    points.push({ key: `${year}-${String(month + 1).padStart(2, '0')}`, label: MONTHS[month], added: at.filter((i) => i === m).length, total: at.filter((i) => i <= m).length });
  }
  return points;
}

/** The share of accounts that are active, as a whole percentage. Zero when there are no accounts. */
export const activeShare = (active: number, inactive: number): number => (active + inactive === 0 ? 0 : Math.round((active / (active + inactive)) * 100));

export interface ActivityItem { id: string; when: string; text: string; kind: 'account' | 'project' | 'class' }

/** The newest items first, dropping any without a usable date. */
export function latestActivity(items: ActivityItem[], limit = 10): ActivityItem[] {
  return items
    .filter((i) => !Number.isNaN(Date.parse(i.when)))
    .sort((a, b) => Date.parse(b.when) - Date.parse(a.when))
    .slice(0, limit);
}
