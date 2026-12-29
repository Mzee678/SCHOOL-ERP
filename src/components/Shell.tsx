import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useTheme } from '../hooks/useTheme';
import { navFor } from '../nav';
import { BrandName, Logo } from './Brand';
import { Icon } from './Icon';
import NotificationBell from './NotificationBell';
import TopBar from './TopBar';

const NAV_KEY = 'bs-nav';
const readWide = (): boolean => { try { return localStorage.getItem(NAV_KEY) !== 'slim'; } catch { return true; } };

export default function Shell() {
  const { profile, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const [wide, setWide] = useState(readWide);
  if (!profile) return null;

  const togglePanel = () => {
    const next = !wide;
    setWide(next);
    try { localStorage.setItem(NAV_KEY, next ? 'wide' : 'slim'); } catch { /* ignore */ }
  };
  const base = 'flex h-[42px] w-full items-center gap-3 rounded-2xl text-mute transition-colors hover:text-ink hover:shadow-soft max-md:w-[42px] max-md:justify-center max-md:px-0';
  const pad = wide ? 'justify-start px-[11px]' : 'justify-center px-0';
  const label = (text: string) => <span className={wide ? 'whitespace-nowrap text-[13px] max-md:hidden' : 'hidden'}>{text}</span>;

  return (
    <div className={`mx-auto grid max-w-[1180px] gap-5 rounded-[28px] bg-panel p-4 shadow-2xl max-md:grid-cols-1 max-md:rounded-[22px] max-md:p-2.5 ${wide ? 'grid-cols-[224px_1fr]' : 'grid-cols-[76px_1fr]'}`}>
      <nav aria-label="Menu" className="sticky top-5 flex h-[calc(100vh-72px)] min-h-[460px] flex-col gap-2 self-start rounded-[30px] bg-panel p-3 shadow-raised max-md:static max-md:h-auto max-md:min-h-0 max-md:flex-row max-md:justify-around max-md:rounded-[20px]">
        <div className={`mb-5 flex items-center gap-2.5 text-ink max-md:hidden ${wide ? 'justify-start pl-1' : 'justify-center'}`}>
          <Logo />
          {wide && <BrandName className="text-[15px]" />}
        </div>
        {navFor(profile.role).map((item) => (
          <NavLink key={item.to} to={item.to} end title={item.label}
            className={({ isActive }) => `${base} ${pad} ${isActive ? 'bg-panel text-accd shadow-inset' : ''}`}>
            <Icon name={item.icon} />{label(item.label)}
          </NavLink>
        ))}
        <div className="flex-1 max-md:hidden" />
        <button type="button" onClick={togglePanel} title="Collapse or expand the side panel" aria-label="Collapse or expand the side panel" className={`${base} ${pad} max-md:hidden`}>
          <Icon name="chev" className={`h-5 w-5 transition-transform ${wide ? '' : 'rotate-180'}`} />{label('Collapse panel')}
        </button>
        <NotificationBell uid={profile.id} showLabel={wide} buttonClass={`${base} ${pad}`} />
        <button type="button" onClick={toggle} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label="Switch light or dark mode" className={`${base} ${pad}`}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />{label(theme === 'dark' ? 'Light mode' : 'Dark mode')}
        </button>
        <button type="button" onClick={() => void signOut()} title="Sign out" aria-label="Sign out" className={`${base} ${pad}`}>
          <Icon name="out" />{label('Sign out')}
        </button>
      </nav>
      <main className="min-w-0 py-1.5">{(profile.role === 'admin' || profile.role === 'school') && <TopBar admin={profile.role === 'admin'} />}<Outlet /></main>
    </div>
  );
}
