const PATHS = {
  home: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  code: 'm8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14',
  join: 'M9 8a3 3 0 1 0 0 .1M3 19c0-3 3-5 6-5s6 2 6 5M18 8v6M15 11h6',
  out: 'M9 4H5v16h4M16 8l4 4-4 4M20 12H9',
  chev: 'M13 17l-5-5 5-5M18 17l-5-5 5-5',
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  const filled = name === 'bolt';
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-grid h-[34px] w-[34px] flex-none place-items-center rounded-xl bg-gradient-to-br from-[#b59cf5] to-[#6d60c0] text-white">
      <Icon name="bolt" className="h-[18px] w-[18px]" />
    </span>
  );
}
