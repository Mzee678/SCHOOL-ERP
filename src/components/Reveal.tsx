import { useState, type ReactNode } from 'react';

/** Keeps a form tucked behind a button. It stays mounted, so typed text and new passwords survive closing. */
export default function Reveal({ label, startOpen = false, children }: { label: string; startOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="mb-3">
      <button type="button" className="btn btn-primary mb-3" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : label}</button>
      <div hidden={!open}>{children}</div>
    </div>
  );
}
