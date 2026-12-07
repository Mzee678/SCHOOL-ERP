import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Workspace from './Workspace';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown> }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));
// The real editor is covered by its own tests; here a plain box stands in so typing can be simulated.
vi.mock('../../components/CodeEditor', () => ({ default: ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} /> }));

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/work" element={<Workspace />} /><Route path="/class/:id/work" element={<Workspace />} /></Routes>
  </MemoryRouter>,
);
const iframe = () => screen.getByTitle('Preview') as HTMLIFrameElement;

beforeEach(() => { h.tables = {}; });

describe('Workspace', () => {
  it('free space offers HTML, CSS and JavaScript', async () => {
    renderAt('/work');
    expect(await screen.findByRole('tab', { name: 'HTML' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'CSS' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'JavaScript' })).toBeInTheDocument();
  });

  it('a CSS-only class shows only the CSS tab and the tutor page in the preview', async () => {
    h.tables.classes = { data: { id: 'c1', name: 'CSS club', workspace_tabs: ['css'], workspace_html: '<h1>Style me</h1>' }, error: null };
    renderAt('/class/c1/work');
    expect(await screen.findByRole('tab', { name: 'CSS' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'HTML' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'JavaScript' })).not.toBeInTheDocument();
    expect(iframe().getAttribute('srcdoc')).toContain('<h1>Style me</h1>');
    expect(screen.getByRole('link', { name: /Back to CSS club/ })).toHaveAttribute('href', '/class/c1');
  });

  it('typing updates the live preview', async () => {
    h.tables.classes = { data: { id: 'c1', name: 'CSS club', workspace_tabs: ['css'], workspace_html: '<h1>Style me</h1>' }, error: null };
    renderAt('/class/c1/work');
    const editor = await screen.findByLabelText('Code editor');
    await userEvent.clear(editor);
    await userEvent.type(editor, 'h1{{color:hotpink}');
    await waitFor(() => expect(iframe().getAttribute('srcdoc')).toContain('h1{color:hotpink}'), { timeout: 3000 });
  });

  it('the preview is sandboxed so learner code cannot reach the page', async () => {
    renderAt('/work');
    await screen.findByRole('tab', { name: 'HTML' });
    expect(iframe().getAttribute('sandbox')).toBe('allow-scripts');
  });

  it('lists saved projects', async () => {
    h.tables.coding_projects = { data: [{ id: 'p1', name: 'My web page', updated_at: '2026-11-01T10:00:00Z' }], error: null };
    renderAt('/work');
    expect(await screen.findByText('My web page')).toBeInTheDocument();
  });
});
