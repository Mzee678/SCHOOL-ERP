import fullLight from '../assets/logo-full.png';
import fullDark from '../assets/logo-full-dark.png';
import markLight from '../assets/logo-mark.png';
import markDark from '../assets/logo-mark-dark.png';

export const BRAND_NAME = 'CodezAfrica';

/** The curly-brace mark. A white-and-orange copy is swapped in for dark mode, so it is never black on dark. */
export function Logo({ className = 'h-9 w-auto' }: { className?: string }) {
  return (
    <span className="inline-flex flex-none">
      <img src={markLight} alt="" className={`${className} dark:hidden`} />
      <img src={markDark} alt="" aria-hidden="true" className={`${className} hidden dark:block`} />
    </span>
  );
}

/** The whole logo: mark, name and the line "Learn. Code. Create." */
export function FullLogo({ className = 'h-auto w-56' }: { className?: string }) {
  return (
    <span className="inline-flex">
      <img src={fullLight} alt={BRAND_NAME} className={`${className} dark:hidden`} />
      <img src={fullDark} alt="" aria-hidden="true" className={`${className} hidden dark:block`} />
    </span>
  );
}

/** The name as text, in the logo's black and orange. */
export function BrandName({ className = '' }: { className?: string }) {
  return <span className={`font-semibold tracking-[1.5px] ${className}`} aria-label={BRAND_NAME}>CODEZ<b className="font-semibold text-coral">AFRICA</b></span>;
}
