import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ToolPage from './ToolPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown> }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }) } };
});
const ok = (data: unknown) => ({ data, error: null });
const renderAt = (tool: string) => render(
  <MemoryRouter initialEntries={[`/class/c1/tool/${tool}`]}><Routes><Route path="/class/:id/tool/:tool" element={<ToolPage />} /></Routes></MemoryRouter>,
);
beforeEach(() => { h.tables = { classes: ok({ id: 'c1', name: 'Grade 6 Java', tools: ['builtin', 'java', 'scratch', 'wokwi'] }) }; });

describe('ToolPage (embedded: Java)', () => {
  it('shows the editor inside the page, in a sandbox that cannot take over this site', async () => {
    renderAt('java');
    const frame = await screen.findByTitle('Java');
    expect(frame).toHaveAttribute('src', 'https://onecompiler.com/embed/java');
    const sandbox = frame.getAttribute('sandbox') ?? '';
    expect(sandbox).toContain('allow-scripts');
    expect(sandbox).not.toContain('allow-top-navigation');
    expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer');
  });
  it('always offers a new-tab fallback that opens safely', async () => {
    renderAt('java');
    const a = await screen.findByRole('link', { name: 'open Java in a new tab' });
    expect(a).toHaveAttribute('href', 'https://onecompiler.com/embed/java');
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it('tells the learner how to hand in, and warns about a third-party site', async () => {
    renderAt('java');
    expect(await screen.findByText(/Use the Share option on the site/)).toBeInTheDocument();
    expect(screen.getByText(/run by another company/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Grade 6 Java/ })).toHaveAttribute('href', '/class/c1');
  });
});

describe('ToolPage (own tab: Scratch and Arduino)', () => {
  it('opens Scratch in its own tab instead of framing it, because Scratch cannot be framed', async () => {
    renderAt('scratch');
    const a = await screen.findByRole('link', { name: 'Open Scratch' });
    expect(a).toHaveAttribute('href', 'https://scratch.mit.edu/projects/editor/');
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByTitle('Scratch')).not.toBeInTheDocument();
    expect(screen.getByText(/save the project to your computer as an \.sb3 file/)).toBeInTheDocument();
  });
  it('opens the Arduino simulator in its own tab', async () => {
    renderAt('wokwi');
    expect(await screen.findByRole('link', { name: 'Open Arduino simulator (Wokwi)' })).toHaveAttribute('href', 'https://wokwi.com/projects/new/arduino-uno');
  });
});

describe('ToolPage (not allowed)', () => {
  it('refuses a tool the tutor did not choose for this class', async () => {
    renderAt('python');
    expect(await screen.findByText('This coding space is not part of this class.')).toBeInTheDocument();
    expect(screen.queryByTitle('Python')).not.toBeInTheDocument();
  });
  it('refuses a tool that does not exist', async () => {
    renderAt('hackertool');
    expect(await screen.findByText('This coding space is not part of this class.')).toBeInTheDocument();
  });
  it('sends the web space to its own page rather than framing anything', async () => {
    renderAt('builtin');
    expect(await screen.findByText('This coding space is not part of this class.')).toBeInTheDocument();
  });
  it('refuses everything when the class has no tools saved except the web space', async () => {
    h.tables.classes = ok({ id: 'c1', name: 'Old class' });
    renderAt('java');
    expect(await screen.findByText('This coding space is not part of this class.')).toBeInTheDocument();
  });
  it('shows an error when the class cannot be loaded', async () => {
    h.tables.classes = { data: null, error: { message: 'column classes.tools does not exist' } };
    renderAt('java');
    expect(await screen.findByRole('alert')).toHaveTextContent(/does not exist/);
  });
});
