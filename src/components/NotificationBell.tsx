import { useState } from 'react';
import { useNotifications } from '../hooks/useNotifications';
import { formatWhen } from '../lib/format';

const BELL = 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 0 0 4 0';

export default function NotificationBell({ uid, buttonClass, showLabel }: { uid: string; buttonClass: string; showLabel: boolean }) {
  const { items, unread, markAllRead } = useNotifications(uid);
  const [open, setOpen] = useState(false);

  const toggle = () => { const next = !open; setOpen(next); if (next) void markAllRead(); };

  return (
    <div className="relative max-md:static">
      <button type="button" onClick={toggle} aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={open} title="Notifications" className={buttonClass}>
        <span className="relative">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BELL} /></svg>
          {unread > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-semibold text-black" data-testid="unread-count">{unread}</span>}
        </span>
        {showLabel && <span className="whitespace-nowrap text-[13px] max-md:hidden">Notifications</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="fixed bottom-20 left-4 z-50 max-h-[60vh] w-80 overflow-auto rounded-2xl bg-panel p-3 text-ink shadow-2xl max-md:inset-x-3 max-md:bottom-auto max-md:top-16 max-md:w-auto">
          <div className="mb-1.5 flex items-center justify-between"><b className="text-sm">Notifications</b><button type="button" className="btn" onClick={() => setOpen(false)}>Close</button></div>
          {items.length === 0 && <div className="py-3 text-mute">Nothing yet.</div>}
          {items.map((n) => (
            <div key={n.id} className="row-item"><div className="min-w-0 flex-1"><b className="text-[13px]">{n.title}</b>
              {n.body && <small className="block text-xs">{n.body}</small>}<small className="block text-[11px] text-mute">{formatWhen(n.created_at)}</small></div></div>
          ))}
        </div>
      )}
    </div>
  );
}
