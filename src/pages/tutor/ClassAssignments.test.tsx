import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassAssignments from './ClassAssignments';
import type { ManagedClass } from './types';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], rpc: vi.fn(), signed: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])), rpc: h.rpc, storage: { from: () => ({ createSignedUrl: h.signed }) } } };
});
const ok = (data: unknown) => ({ data, error: null });
const cls: ManagedClass = {
  id: 'c1', name: 'Grade 6', grade_level: 6, workspace_tabs: ['html', 'css', 'js'], workspace_html: '', announcement: '', class_codes: [], class_courses: [],
  class_memberships: [{ student_id: 's1', profiles: { display_name: 'Amina', username: 'amina' } }, { student_id: 's2', profiles: { display_name: 'Brian', username: 'brian' } }],
};
const assignment = { id: 'a1', title: 'Build a page', instructions: 'Do it', due_at: '2026-11-10T10:00:00Z' };
const sub = { id: 'sub1', assignment_id: 'a1', student_id: 's1', files: { html: '<h1>Hi</h1>' }, submitted_at: '2026-11-11T09:00:00Z', grade: null, profiles: { display_name: 'Amina' } };

beforeEach(() => { h.log = []; h.rpc.mockReset().mockResolvedValue({ data: null, error: null }); window.confirm = vi.fn(() => true); h.tables = { assignments: ok([assignment]), submissions: ok([sub]) }; });
const openSubs = async () => { render(<ClassAssignments cls={cls} />); await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' })); };

describe('ClassAssignments', () => {
  it('shows how many have handed in', async () => {
    render(<ClassAssignments cls={cls} />);
    expect(await screen.findByText(/1 of 2 handed in/)).toBeInTheDocument();
  });
  it('creates an assignment for this class with a deadline', async () => {
    render(<ClassAssignments cls={cls} />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Loops');
    await userEvent.type(screen.getByLabelText(/^Instructions/), 'Write a loop');
    await userEvent.type(screen.getByLabelText(/Deadline/), '2026-12-01T09:00');
    await userEvent.click(screen.getByRole('button', { name: 'Create assignment' }));
    await waitFor(() => expect(h.log.some(([t, m]) => t === 'assignments' && m === 'insert')).toBe(true));
    const arg = h.log.find(([t, m]) => t === 'assignments' && m === 'insert')![2][0] as Record<string, unknown>;
    expect(arg).toMatchObject({ class_id: 'c1', title: 'Loops', instructions: 'Write a loop', kind: 'project', time_limit_minutes: null });
    expect(typeof arg.due_at).toBe('string');
  });
  it('needs a title', async () => {
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Create assignment' }));
    expect(screen.getByText('Give the assignment a title.')).toBeInTheDocument();
  });
  it('lists who handed in, who did not, and marks late work', async () => {
    await openSubs();
    expect(await screen.findByText(/Submissions: Build a page/)).toBeInTheDocument();
    expect(screen.getByText(/· late/)).toBeInTheDocument();
    expect(screen.getByText('Not handed in: Brian')).toBeInTheDocument();
  });
  it('grades with a comment through the server function', async () => {
    await openSubs();
    await userEvent.type(await screen.findByLabelText('Grade for Amina'), '88');
    await userEvent.type(screen.getByLabelText('Comment for Amina'), 'Nice work');
    await userEvent.click(screen.getByRole('button', { name: 'Save grade for Amina' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('grade_submission', { p_submission: 'sub1', p_grade: 88, p_comment: 'Nice work' }));
  });
  it.each(['', '120', 'abc'])('refuses the grade "%s" without calling the server', async (bad) => {
    await openSubs();
    const box = await screen.findByLabelText('Grade for Amina');
    if (bad) await userEvent.type(box, bad);
    await userEvent.click(screen.getByRole('button', { name: 'Save grade for Amina' }));
    expect(await screen.findByText('Type a grade from 0 to 100.')).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it("previews the learner's work in a sandbox", async () => {
    await openSubs();
    await userEvent.click(await screen.findByRole('button', { name: 'Preview Amina' }));
    const frame = screen.getByTitle('Work by Amina');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Hi</h1>');
  });
  it('deletes an assignment only after confirming', async () => {
    window.confirm = vi.fn(() => false);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Build a page' }));
    expect(h.log.some(([, m]) => m === 'delete')).toBe(false);
  });
});

describe('ClassAssignments (kinds, timers, retries)', () => {
  const insert = () => h.log.find(([t, m]) => t === 'assignments' && m === 'insert')?.[2][0] as Record<string, unknown> | undefined;

  it('creates a timed file-upload assignment (for example a Scratch game)', async () => {
    render(<ClassAssignments cls={cls} />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Scratch game');
    await userEvent.selectOptions(screen.getByLabelText('Learners hand in a'), 'file');
    await userEvent.type(screen.getByLabelText(/Time limit in minutes/), '90');
    await userEvent.click(screen.getByRole('button', { name: 'Create assignment' }));
    await waitFor(() => expect(insert()).toBeDefined());
    expect(insert()).toMatchObject({ title: 'Scratch game', kind: 'file', time_limit_minutes: 90 });
  });
  it('creates a link assignment (for example a Tinkercad circuit)', async () => {
    render(<ClassAssignments cls={cls} />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Arduino circuit');
    await userEvent.selectOptions(screen.getByLabelText('Learners hand in a'), 'link');
    await userEvent.click(screen.getByRole('button', { name: 'Create assignment' }));
    await waitFor(() => expect(insert()).toMatchObject({ kind: 'link', time_limit_minutes: null }));
  });
  it.each(['0', '601', 'abc', '1.5'])('refuses a time limit of "%s"', async (bad) => {
    render(<ClassAssignments cls={cls} />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Loops');
    await userEvent.type(screen.getByLabelText(/Time limit in minutes/), bad);
    await userEvent.click(screen.getByRole('button', { name: 'Create assignment' }));
    expect(await screen.findByText(/Time limit must be a whole number of minutes from 1 to 600/)).toBeInTheDocument();
    expect(insert()).toBeUndefined();
  });
  it('shows the kind and time limit in the list', async () => {
    h.tables.assignments = ok([{ ...assignment, kind: 'file', time_limit_minutes: 60 }]);
    render(<ClassAssignments cls={cls} />);
    expect(await screen.findByText('Timed 1 hour')).toBeInTheDocument();
    expect(screen.getByText(/File upload ·/)).toBeInTheDocument();
  });
  it('opens a handed-in file through a short-lived private link', async () => {
    h.tables.assignments = ok([{ ...assignment, kind: 'file' }]);
    h.tables.submissions = ok([{ ...sub, files: {}, file_path: 'c1/a1/s1/x-game.sb3', file_name: 'game.sb3' }]);
    h.signed.mockResolvedValue({ data: { signedUrl: 'https://files.example/signed' }, error: null });
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open file from Amina' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://files.example/signed', '_blank', 'noopener'));
    expect(h.signed).toHaveBeenCalledWith('c1/a1/s1/x-game.sb3', 3600);
    open.mockRestore();
  });
  it('opens a handed-in link safely in a new tab', async () => {
    h.tables.assignments = ok([{ ...assignment, kind: 'link' }]);
    h.tables.submissions = ok([{ ...sub, files: {}, link_url: 'https://www.tinkercad.com/things/abc' }]);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    const a = await screen.findByRole('link', { name: 'Open link from Amina' });
    expect(a).toHaveAttribute('href', 'https://www.tinkercad.com/things/abc');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it('only offers a preview for coding space projects', async () => {
    h.tables.assignments = ok([{ ...assignment, kind: 'file' }]);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    await screen.findByLabelText('Grade for Amina');
    expect(screen.queryByRole('button', { name: 'Preview Amina' })).not.toBeInTheDocument();
  });
  it('lets the tutor give a retry on a timed assignment', async () => {
    h.tables.assignments = ok([{ ...assignment, time_limit_minutes: 60 }]);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Allow retry for Amina' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('allow_retry', { p_kind: 'assignment', p_item: 'a1', p_student: 's1' }));
  });
  it('does not offer a retry on an assignment without a timer', async () => {
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    await screen.findByLabelText('Grade for Amina');
    expect(screen.queryByRole('button', { name: /Allow retry/ })).not.toBeInTheDocument();
  });

  it('previews a handed-in Scratch link inside the page, in a sandbox', async () => {
    h.tables.assignments = ok([{ ...assignment, kind: 'link' }]);
    h.tables.submissions = ok([{ ...sub, files: {}, link_url: 'https://scratch.mit.edu/projects/414716080/' }]);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Preview link from Amina' }));
    const frame = screen.getByTitle('Linked work by Amina');
    expect(frame).toHaveAttribute('src', 'https://scratch.mit.edu/projects/414716080/embed');
    expect(frame.getAttribute('sandbox')).not.toMatch(/top-navigation/);
    expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer');
  });
  it.each(['https://wokwi.com/projects/123', 'https://scratch.mit.edu.evil.com/projects/123', 'https://www.tinkercad.com/things/abc'])('offers no inline preview for %s, only the safe new-tab link', async (url) => {
    h.tables.assignments = ok([{ ...assignment, kind: 'link' }]);
    h.tables.submissions = ok([{ ...sub, files: {}, link_url: url }]);
    render(<ClassAssignments cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submissions for Build a page' }));
    expect(await screen.findByRole('link', { name: 'Open link from Amina' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('button', { name: 'Preview link from Amina' })).not.toBeInTheDocument();
  });
});
