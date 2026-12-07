import { formatRemaining, urgency } from '../lib/timer';

/** A running clock. The colour changes at 5 minutes and again at 1 minute. */
export default function Countdown({ ms, label = 'Time left' }: { ms: number; label?: string }) {
  const u = urgency(ms);
  const colour = u === 'urgent' ? 'text-err' : u === 'warning' ? 'text-brand-ink' : 'text-ink';
  return (
    <div role="timer" aria-label={label} className="inline-flex items-baseline gap-2 rounded-2xl px-4 py-2 shadow-inset">
      <span className="text-xs text-mute">{label}</span>
      <span className={`font-mono text-2xl font-semibold tabular-nums ${colour}`} data-urgency={u}>{formatRemaining(ms)}</span>
    </div>
  );
}
