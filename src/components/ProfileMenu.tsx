import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useTheme } from '../hooks/useTheme';

const ROLE_LABEL: Record<string, string> = { admin: 'Platform administrator', school: 'School administrator', tutor: 'Tutor', learner: 'Learner', family: 'Parent' };

export const initialsOf = (name: string): string => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

/** The signed-in person's menu in the top bar: who they are, light or dark mode, and sign out. */
export default function ProfileMenu() {
  const { profile, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!profile) return null;
  const name = profile.display_name;
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" className="flex cursor-pointer items-center gap-2.5 rounded-2xl border-0 bg-panel py-1.5 pl-1.5 pr-3 shadow-soft" aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${name}`} onClick={() => setOpen((o) => !o)}>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-acc text-[13px] font-semibold text-white" aria-hidden="true">{initialsOf(name)}</span>
        <span className="hidden max-w-[140px] truncate text-[13px] font-semibold text-ink md:block">{name}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-30 w-[240px] rounded-2xl bg-panel p-2 shadow-raised">
          <div className="border-b border-line px-3 pb-2.5 pt-2"><b className="block truncate">{name}</b><span className="text-xs text-mute">{ROLE_LABEL[profile.role] ?? profile.role}</span></div>
          <button type="button" role="menuitem" className="mt-1 flex w-full cursor-pointer rounded-xl border-0 bg-transparent px-3 py-2.5 text-left text-[13px] text-ink hover:bg-bg" onClick={() => { toggle(); setOpen(false); }}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <button type="button" role="menuitem" className="flex w-full cursor-pointer rounded-xl border-0 bg-transparent px-3 py-2.5 text-left text-[13px] text-ink hover:bg-bg" onClick={() => void signOut()}>Sign out</button>
        </div>
      )}
    </div>
  );
}
