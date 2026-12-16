import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Workspace from './Workspace';

const h = vi.hoisted(() => ({ log: [] as [string, string][], list: [] as unknown[], row: null as unknown }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  const ok = (data: unknown) => ({ data, error: null });
  return { supabase: { from: (t: string) => chain((calls: [string, unknown[]][]) => {
    if (t !== 'coding_projects') return ok([]);
    if (calls.some(([m]) => m === 'insert')) return ok({ id: 'p-new' });
    if (calls.some(([m]) => m === 'single')) return ok(h.row);
    return ok(h.list);
  }, (m) => h.log.push([t, m])) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));
vi.mock('../../components/CodeEditor', () => ({ default: ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} /> }));

const renderFree = () => render(<MemoryRouter initialEntries={['/work']}><Routes><Route path="/work" element={<Workspace />} /></Routes></MemoryRouter>);
const writes = (table: string, method: string) => h.log.filter(([t, m]) => t === table && m === method).length;
const catProject = { id: 'p1', name: 'Cat page', updated_at: '2026-12-01T10:00:00Z' };
const scroll = vi.fn();

beforeEach(() => {
  h.log = []; h.list = []; h.row = null; scroll.mockReset();
  Element.prototype.scrollIntoView = scroll;
  vi.restoreAllMocks();
});

const type = async (text: string) => { const ed = await screen.findByLabelText('Code editor'); await userEvent.clear(ed); await userEvent.type(ed, text); };

describe('Saving a project', () => {
  it('says the project was saved, and where to find it', async () => {
    renderFree();
    await type('hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Saved at \d\d:\d\d\. You can find it in My projects below\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Saved/ })).toBeInTheDocument();
  });

  it('shows the confirmation right under the buttons, above the editor', async () => {
    renderFree();
    await type('hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const msg = await screen.findByRole('status');
    const editor = screen.getByLabelText('Code editor');
    expect(msg.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('pressing Save again with nothing new writes nothing to the database', async () => {
    renderFree();
    await type('hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/Saved at/);
    const before = h.log.length;
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(await screen.findByText('Already saved. There is nothing new to save.')).toBeInTheDocument();
    expect(h.log.length).toBe(before);
  });

  it('keeps a restore point at most once in ten minutes, however often Save is pressed', async () => {
    h.list = [catProject]; h.row = { id: 'p1', name: 'Cat page', files: { html: '<h1>Cats</h1>', css: '', js: '' } };
    renderFree();
    await userEvent.click(await screen.findByRole('button', { name: 'Open Cat page' }));
    await screen.findByText(/Opened Cat page/);
    for (const text of ['one', 'two', 'three']) {
      await type(text);
      await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
      await waitFor(() => expect(screen.getByText(/Saved at/)).toBeInTheDocument());
    }
    expect(writes('project_versions', 'insert')).toBe(1);
    expect(writes('coding_projects', 'update')).toBeGreaterThanOrEqual(3);
  });
});

describe('Opening a project', () => {
  beforeEach(() => { h.list = [catProject, { id: 'p2', name: 'Dog page', updated_at: '2026-12-02T10:00:00Z' }]; h.row = { id: 'p1', name: 'Cat page', files: { html: '<h1>Cats</h1>', css: '', js: '' } }; });

  it('loads it into the editor above, scrolls there and says so', async () => {
    renderFree();
    await userEvent.click(await screen.findByRole('button', { name: 'Open Cat page' }));
    expect(await screen.findByText('Opened Cat page. Keep coding, it saves by itself.')).toBeInTheDocument();
    expect(screen.getByLabelText('Code editor')).toHaveValue('<h1>Cats</h1>');
    expect(screen.getByLabelText('Project name')).toHaveValue('Cat page');
    expect(scroll).toHaveBeenCalled();
  });

  it('marks the project that is open now', async () => {
    renderFree();
    await userEvent.click(await screen.findByRole('button', { name: 'Open Cat page' }));
    expect(await screen.findByText('Open now')).toBeInTheDocument();
  });

  it('opening the project that is already open just takes you back to the editor', async () => {
    renderFree();
    await userEvent.click(await screen.findByRole('button', { name: 'Open Cat page' }));
    await screen.findByText(/Opened Cat page/);
    scroll.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Open Cat page' }));
    expect(await screen.findByText('This project is already open in the editor.')).toBeInTheDocument();
    expect(scroll).toHaveBeenCalled();
  });

  it('asks before replacing work that was never saved, and keeps it if you say no', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderFree();
    await type('my unsaved game');
    await userEvent.click(await screen.findByRole('button', { name: 'Open Cat page' }));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByLabelText('Code editor')).toHaveValue('my unsaved game');
    expect(screen.queryByText(/Opened Cat page/)).not.toBeInTheDocument();
  });

  it('opens it after you agree to leave the unsaved work', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderFree();
    await type('my unsaved game');
    await userEvent.click(await screen.findByRole('button', { name: 'Open Cat page' }));
    expect(await screen.findByText(/Opened Cat page/)).toBeInTheDocument();
    expect(screen.getByLabelText('Code editor')).toHaveValue('<h1>Cats</h1>');
  });

  it('does not ask when the work is already saved', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    renderFree();
    await type('hello');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/Saved at/);
    await userEvent.click(screen.getByRole('button', { name: 'Open Cat page' }));
    await screen.findByText(/Opened Cat page/);
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('New project', () => {
  it('asks before throwing away unsaved work', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderFree();
    await type('precious');
    await userEvent.click(screen.getByRole('button', { name: 'New project' }));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByLabelText('Code editor')).toHaveValue('precious');
  });
});
