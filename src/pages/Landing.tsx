import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import markDark from '../assets/logo-mark-dark.png';
import { BrandName, Logo } from '../components/Brand';
import { Icon } from '../components/Icon';
import arduinoLogo from '../assets/courses/arduino.webp';
import cssLogo from '../assets/courses/css.webp';
import htmlLogo from '../assets/courses/html.webp';
import javaLogo from '../assets/courses/java.webp';
import javascriptLogo from '../assets/courses/javascript.webp';
import pythonLogo from '../assets/courses/python.webp';
import scratchLogo from '../assets/courses/scratch.webp';
import { useTheme } from '../hooks/useTheme';
import { filterCourses, type LandingCourse } from '../lib/landing';
import './landing.css';

const TOOLS: { name: string; badge: string }[] = [
  { name: 'HTML', badge: '</>' }, { name: 'CSS', badge: '#' }, { name: 'JavaScript', badge: 'JS' }, { name: 'Java', badge: 'J' },
  { name: 'Python', badge: 'Py' }, { name: 'Scratch', badge: 'S' }, { name: 'Arduino', badge: '∞' },
];

const LOGOS: Record<string, string> = {
  html: htmlLogo, css: cssLogo, javascript: javascriptLogo, java: javaLogo, python: pythonLogo, scratch: scratchLogo, arduino: arduinoLogo,
};

function scrollToId(id: string) {
  const el = document.getElementById(id);
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

function Svg({ d, className = 'h-6 w-6' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** A learner at a laptop, drawn in the brand colours. Decorative only. */
function HeroArt() {
  return (
    <div className="ln-art" aria-hidden="true">
      <svg viewBox="0 0 520 520">
        <defs>
          <linearGradient id="ln-disc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8a3fd0" /><stop offset="1" stopColor="#2a1670" /></linearGradient>
        </defs>
        <circle cx="260" cy="268" r="238" fill="none" stroke="#6d60c0" strokeWidth="2.5" strokeDasharray="7 9" />
        <circle cx="260" cy="268" r="206" fill="url(#ln-disc)" />
        {/* learner */}
        <path d="M150 352C150 262 196 226 260 226S370 262 370 352Z" fill="#fb9704" />
        <rect x="244" y="196" width="32" height="40" rx="14" fill="#e9b48c" />
        <circle cx="260" cy="168" r="40" fill="#f2c9a6" />
        <path d="M219 166C219 134 240 122 262 122S301 138 301 166C292 150 276 146 260 146S229 150 219 166Z" fill="#2b1b17" />
        <circle cx="246" cy="174" r="3.2" fill="#2b1b17" /><circle cx="274" cy="174" r="3.2" fill="#2b1b17" />
        <path d="M249 188Q260 197 271 188" fill="none" stroke="#2b1b17" strokeWidth="3" strokeLinecap="round" />
        {/* laptop */}
        <rect x="150" y="270" width="220" height="132" rx="14" fill="#12101c" stroke="#d9ccff" strokeWidth="4" />
        <circle cx="168" cy="286" r="4" fill="#ff6b6b" /><circle cx="182" cy="286" r="4" fill="#ffd166" /><circle cx="196" cy="286" r="4" fill="#5fcf97" />
        <rect x="170" y="306" width="62" height="7" rx="3.5" fill="#a79df0" /><rect x="170" y="322" width="96" height="7" rx="3.5" fill="#6d60c0" />
        <rect x="186" y="338" width="70" height="7" rx="3.5" fill="#6d60c0" /><rect x="170" y="354" width="48" height="7" rx="3.5" fill="#a79df0" />
        <text x="312" y="352" textAnchor="middle" fontSize="64" fontWeight="600" fill="#fb9704" fontFamily="Outfit, system-ui, sans-serif">{'{ }'}</text>
        <path d="M128 402H392L378 424H142Z" fill="#c9bdf2" />
        {/* floating bubbles */}
        <g className="ln-float"><circle cx="118" cy="132" r="42" fill="#c9bdf2" fillOpacity=".55" stroke="#fff" strokeOpacity=".5" /><text x="118" y="143" textAnchor="middle" fontSize="30" fontWeight="600" fill="#2a1670" fontFamily="ui-monospace, monospace">{'</>'}</text></g>
        <g className="ln-float d2"><circle cx="270" cy="40" r="36" fill="#c9bdf2" fillOpacity=".55" stroke="#fff" strokeOpacity=".5" /><text x="270" y="52" textAnchor="middle" fontSize="30" fontWeight="600" fill="#2a1670" fontFamily="ui-monospace, monospace">JS</text></g>
        <g className="ln-float d3"><circle cx="430" cy="118" r="40" fill="#c9bdf2" fillOpacity=".55" stroke="#fff" strokeOpacity=".5" /><text x="430" y="130" textAnchor="middle" fontSize="32" fontWeight="600" fill="#2a1670" fontFamily="ui-monospace, monospace">#</text></g>
        <circle cx="64" cy="268" r="9" fill="#6d60c0" /><circle cx="470" cy="300" r="11" fill="#fb9704" /><circle cx="200" cy="500" r="12" fill="#6d60c0" />
      </svg>
      <span className="ln-pill" style={{ left: '2%', top: '60%' }}>Learn</span>
      <span className="ln-pill" style={{ right: '0%', top: '50%' }}>Code</span>
      <span className="ln-pill" style={{ right: '16%', bottom: '4%' }}>Create</span>
    </div>
  );
}

function Shot({ course }: { course: LandingCourse }) {
  return <div className={`ln-shot k-${course.kind}`}><img src={LOGOS[course.id]} alt="" loading="lazy" /></div>;
}

function Benefit({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li>
      <span className="ic">{icon}</span>
      <div><h3>{title}</h3><p>{children}</p></div>
    </li>
  );
}

export default function Landing() {
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState('');
  const shown = filterCourses(query);

  useEffect(() => {
    document.body.classList.add('landing-on');
    return () => document.body.classList.remove('landing-on');
  }, []);

  const search = (e: FormEvent) => { e.preventDefault(); scrollToId('course-list'); };

  return (
    <div className="ln" id="top">
      <header className="ln-head">
        <div className="ln-wrap">
          <Link to="/" className="ln-brand" aria-label="CodezAfrica home"><Logo className="h-9 w-auto" /><BrandName /></Link>
          <nav className="ln-nav" aria-label="Sections">
            <button type="button" onClick={() => scrollToId('top')}>Home</button>
            <button type="button" onClick={() => scrollToId('benefits')}>What you get</button>
            <button type="button" onClick={() => scrollToId('courses')}>Courses</button>
            <button type="button" onClick={() => scrollToId('schools')}>For schools</button>
          </nav>
          <div className="ln-actions">
            <button type="button" className="ln-icon-btn" onClick={toggle} aria-label="Switch light or dark mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
            <Link to="/login" className="ln-btn ln-btn-primary ln-btn-sm">Sign in</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="ln-hero">
          <div className="ln-wrap">
            <div>
              <h1>Learn to code by making things that work.</h1>
              <p>CodezAfrica is where your class learns HTML, CSS, JavaScript, Java, Python, Scratch and Arduino. Join your class, code in the browser, hand in your work and see your grades.</p>
              <div className="ln-cta">
                <Link to="/login" className="ln-btn ln-btn-primary">Join with a class code</Link>
                <button type="button" className="ln-btn ln-btn-ghost" onClick={() => scrollToId('courses')}>See the courses</button>
              </div>
            </div>
            <HeroArt />
          </div>
        </section>

        <div className="ln-band">
          <div className="ln-wrap">
            <ul aria-label="Languages and tools you can learn">
              {TOOLS.map((t) => <li key={t.name}><i aria-hidden="true">{t.badge}</i>{t.name}</li>)}
            </ul>
          </div>
        </div>

        <section className="ln-sec ln-benefits" id="benefits">
          <div className="ln-wrap">
            <div className="ln-frame" aria-hidden="true"><div><img src={markDark} alt="" /></div></div>
            <div>
              <h2>Everything a class needs, in one place</h2>
              <ul className="ln-list">
                <Benefit title="Code right in the browser" icon={<Icon name="code" className="h-6 w-6" />}>
                  Open your class's coding space and run your work straight away. Web pages show live as you type, and Java, Python and C++ run in an embedded editor.
                </Benefit>
                <Benefit title="Timed tests and clear feedback" icon={<Svg d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />}>
                  Take timed CATs and assignments, hand in a file or a link, then see your grade and your tutor's comments.
                </Benefit>
                <Benefit title="Families stay in the picture" icon={<Icon name="join" className="h-6 w-6" />}>
                  Parents link to their child's account and follow progress, grades, attendance and badges.
                </Benefit>
              </ul>
            </div>
          </div>
        </section>

        <section className="ln-sec ln-courses" id="courses">
          <div className="ln-wrap">
            <div className="ln-head2">
              <h2>Courses your class can take</h2>
              <p>Your tutor chooses the courses and coding spaces for each class. Search to see what is on offer.</p>
            </div>
            <form className="ln-search" onSubmit={search} role="search">
              <input type="search" aria-label="Search courses" placeholder="Try HTML, Java or Scratch" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button type="submit" className="ln-btn ln-btn-primary">Search</button>
            </form>
            <div className="ln-grid" id="course-list">
              {shown.map((c) => (
                <article className="ln-card" key={c.id}>
                  <Shot course={c} />
                  <div className="body">
                    <span className="ln-tag">{c.kindLabel}</span>
                    <h3>{c.title}</h3>
                    <p>{c.blurb}</p>
                    <div className="ln-meta">
                      <span>Code in: <b>{c.codesIn}</b></span>
                      <span>Hand in: <b>{c.handIn}</b></span>
                    </div>
                  </div>
                </article>
              ))}
              {shown.length === 0 && (
                <div className="ln-empty" role="status">
                  <p>No course matches "{query}". Try HTML, Java or Scratch.</p>
                  <button type="button" className="ln-btn ln-btn-light ln-btn-sm" onClick={() => setQuery('')}>Show all courses</button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="ln-sec ln-close" id="schools">
          <div className="ln-wrap">
            <h2>Ready to start?</h2>
            <p>Sign in with the username your school gave you. Joining a class? Keep your class code ready. Accounts for learners, tutors and parents are created by your school.</p>
            <div className="ln-cta">
              <Link to="/login" className="ln-btn ln-btn-primary">Sign in</Link>
              <Link to="/login" className="ln-btn ln-btn-ghost">Join with a class code</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="ln-foot">
        <div className="ln-wrap">
          <span className="ln-brand"><Logo className="h-7 w-auto" /><BrandName className="text-[15px]" /></span>
          <span>Learn. Code. Create.</span>
          <span>© {new Date().getFullYear()} CodezAfrica</span>
        </div>
      </footer>
    </div>
  );
}
