import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassNotes from './ClassNotes';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], upload: vi.fn(), remove: vi.fn(), signed: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: {
    from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])),
    storage: { from: () => ({ upload: h.upload, remove: h.remove, createSignedUrl: h.signed }) },
  } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 't1' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const pdf = (name = 'week 1.pdf', size = 1000) => new File([new Uint8Array(size)], name, { type: 'application/pdf' });
const inserted = () => h.log.find(([t, m]) => t === 'class_notes' && m === 'insert')?.[2][0];

beforeEach(() => { h.log = []; h.tables = { class_notes: ok([]) }; h.upload.mockReset().mockResolvedValue({ error: null }); h.remove.mockReset().mockResolvedValue({ error: null }); h.signed.mockReset(); window.confirm = vi.fn(() => true); });

describe('ClassNotes', () => {
  it('needs a title', async () => {
    render(<ClassNotes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add to class' }));
    expect(screen.getByText('Give the note a title.')).toBeInTheDocument();
    expect(inserted()).toBeUndefined();
  });
  it('adds a text note', async () => {
    render(<ClassNotes classId="c1" />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Week 1');
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Read chapter 1');
    await userEvent.click(screen.getByRole('button', { name: 'Add to class' }));
    await waitFor(() => expect(inserted()).toBeDefined());
    expect(inserted()).toMatchObject({ class_id: 'c1', title: 'Week 1', body: 'Read chapter 1', file_path: null, file_name: null, created_by: 't1' });
    expect(h.upload).not.toHaveBeenCalled();
  });
  it('uploads a file under the class folder, then saves the note', async () => {
    render(<ClassNotes classId="c1" />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Slides');
    await userEvent.upload(screen.getByLabelText(/File \(PDF/), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Add to class' }));
    await waitFor(() => expect(inserted()).toBeDefined());
    const path = h.upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^c1\/[0-9a-f-]+-week_1\.pdf$/);
    expect(inserted()).toMatchObject({ file_path: path, file_name: 'week 1.pdf' });
  });
  it('blocks a file type that is not allowed, before uploading', async () => {
    render(<ClassNotes classId="c1" />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Tool');
    await userEvent.upload(screen.getByLabelText(/File \(PDF/), new File(['x'], 'run.exe'), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Add to class' }));
    expect(screen.getByText(/not allowed/)).toBeInTheDocument();
    expect(h.upload).not.toHaveBeenCalled();
    expect(inserted()).toBeUndefined();
  });
  it('does not save the note if the upload fails', async () => {
    h.upload.mockResolvedValue({ error: { message: 'Bucket not found' } });
    render(<ClassNotes classId="c1" />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Slides');
    await userEvent.upload(screen.getByLabelText(/File \(PDF/), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Add to class' }));
    expect(await screen.findByText('Bucket not found')).toBeInTheDocument();
    expect(inserted()).toBeUndefined();
  });
  it('deleting a note also deletes its file', async () => {
    h.tables.class_notes = ok([{ id: 'n1', title: 'Slides', body: '', file_path: 'c1/x-slides.pdf', file_name: 'slides.pdf', created_at: '2026-11-01T10:00:00Z' }]);
    render(<ClassNotes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Slides' }));
    await waitFor(() => expect(h.log.some(([t, m]) => t === 'class_notes' && m === 'delete')).toBe(true));
    expect(h.remove).toHaveBeenCalledWith(['c1/x-slides.pdf']);
  });
  it('asks before deleting', async () => {
    window.confirm = vi.fn(() => false);
    h.tables.class_notes = ok([{ id: 'n1', title: 'Slides', body: '', file_path: null, file_name: null, created_at: '2026-11-01T10:00:00Z' }]);
    render(<ClassNotes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Slides' }));
    expect(h.log.some(([, m]) => m === 'delete')).toBe(false);
  });
});
