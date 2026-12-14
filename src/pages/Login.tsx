import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { FullLogo } from '../components/Brand';
import { Icon } from '../components/Icon';
import { useTheme } from '../hooks/useTheme';
import { isPlausibleCode } from '../lib/classCode';
import { isValidUsername } from '../lib/username';
import hero from '../assets/hero.svg';

export default function Login() {
  const { signIn, notice } = useAuth();
  const { theme, toggle } = useTheme();
  const [mode, setMode] = useState<'in' | 'join'>('in');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidUsername(username)) return setError('Username: 3 to 30 letters, numbers, dots, dashes or underscores.');
    if (mode === 'join' && !isPlausibleCode(code)) return setError('That class code does not look right.');
    setBusy(true);
    const problem = await signIn(username, password, mode === 'join' ? code : undefined);
    setBusy(false);
    if (problem) setError(problem);
  };

  return (
    <div className="mx-auto mt-[5vh] grid min-h-[min(620px,calc(100vh-40px))] max-w-[1000px] grid-cols-2 overflow-hidden rounded-[30px] bg-panel shadow-2xl max-md:mt-[10vh] max-md:min-h-0 max-md:grid-cols-1">
      <section aria-hidden="true" className="flex items-end overflow-hidden rounded-r-[46px] bg-navy max-md:h-[200px] max-md:justify-center max-md:rounded-b-[40px] max-md:rounded-r-none">
        <img src={hero} alt="" className="h-full w-full object-cover object-bottom" />
      </section>
      <section className="relative flex items-center justify-center px-7 py-10 max-md:px-5 max-md:pb-9 max-md:pt-7">
        <a href="#/" className="absolute left-5 top-5 text-xs text-accd">Back to home</a>
        <button type="button" onClick={toggle} aria-label="Switch light or dark mode"
          className="absolute right-4 top-4 grid h-[38px] w-[38px] place-items-center rounded-xl bg-panel text-accd shadow-soft">
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        <form onSubmit={(e) => void submit(e)} className="w-full max-w-[320px] text-center" noValidate>
          <FullLogo className="mx-auto h-auto w-[250px]" />
          <h1 className="mb-7 mt-1 text-[17px] font-normal">Welcome back!</h1>

          {mode === 'join' && (
            <div className="mb-4 text-left">
              <label htmlFor="code" className="mb-1.5 ml-1.5 block text-[11px] font-medium uppercase tracking-wider">Class code</label>
              <input id="code" className="field" value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7QM-3XPD" maxLength={12} />
            </div>
          )}
          <div className="mb-4 text-left">
            <label htmlFor="username" className="mb-1.5 ml-1.5 block text-[11px] font-medium uppercase tracking-wider">Username</label>
            <input id="username" className="field" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" maxLength={30} autoFocus />
          </div>
          <div className="mb-2 text-left">
            <label htmlFor="password" className="mb-1.5 ml-1.5 block text-[11px] font-medium uppercase tracking-wider">Password</label>
            <div className="relative">
              <input id="password" className="field pr-16" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1.5 text-xs text-accd">{show ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          <button type="button" onClick={() => setError('Ask your school or tutor to reset it.')} className="mb-3.5 ml-auto mr-1 block text-xs text-accd">Forgot password?</button>

          <div role="alert" className="mb-2 min-h-5 text-[13px] text-err">{error}</div>
          <button type="submit" disabled={busy} className="w-full rounded-2xl bg-panel px-4 py-3.5 text-[15px] font-semibold text-ink shadow-raised hover:text-accd active:shadow-inset disabled:opacity-60">
            {busy ? 'Please wait...' : mode === 'join' ? 'Join class' : 'Log in'}
          </button>
          <div className="mt-[18px]">
            <button type="button" onClick={() => { setMode(mode === 'in' ? 'join' : 'in'); setError(''); }} className="text-xs text-accd">
              {mode === 'join' ? 'Back to log in' : 'Have a class code?'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
