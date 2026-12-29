import type { GrowthPoint } from '../lib/adminStats';

const W = 600;
const H = 170;
const TOP = 18;
const BOTTOM = 24;

/** Running total of learners at the end of each month. Drawn without a chart library, with a text table for screen readers. */
export default function GrowthChart({ points }: { points: GrowthPoint[] }) {
  const max = Math.max(1, ...points.map((p) => p.total));
  const step = W / Math.max(1, points.length);
  const bar = step * 0.56;
  const last = points[points.length - 1];
  const summary = last ? `Learners registered: ${last.total} in total, ${last.added} added this month.` : 'No data.';
  return (
    <figure className="m-0">
      <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-auto w-full min-w-[460px] text-acc">
        <line x1="0" x2={W} y1={H - BOTTOM} y2={H - BOTTOM} stroke="currentColor" strokeOpacity=".18" />
        {points.map((p, i) => {
          const h = (p.total / max) * (H - TOP - BOTTOM);
          const x = i * step + (step - bar) / 2;
          return (
            <g key={p.key}>
              <rect x={x} y={H - BOTTOM - h} width={bar} height={Math.max(h, p.total > 0 ? 2 : 0)} rx="4" fill="currentColor" fillOpacity={i === points.length - 1 ? 1 : 0.55}>
                <title>{`${p.label} ${p.key.slice(0, 4)}: ${p.total} learners, ${p.added} new`}</title>
              </rect>
              {p.total > 0 && <text x={x + bar / 2} y={H - BOTTOM - h - 4} textAnchor="middle" fontSize="10" className="fill-mute">{p.total}</text>}
              <text x={x + bar / 2} y={H - 8} textAnchor="middle" fontSize="10" className="fill-mute">{p.label}</text>
            </g>
          );
        })}
      </svg>
      </div>
      <table className="sr-only">
        <caption>Learners registered by month</caption>
        <thead><tr><th>Month</th><th>New</th><th>Total</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.key}><td>{p.label} {p.key.slice(0, 4)}</td><td>{p.added}</td><td>{p.total}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
