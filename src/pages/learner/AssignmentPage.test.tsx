import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AssignmentPage from './AssignmentPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], startTimed: vi.fn(), upload: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: {
    from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])),
    storage: { from: () => ({ upload: h.upload }) },
  } };
});
vi.mock('../../lib/api', () => ({ startTimed: h.startTimed }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));

const ok = (data: unknown) => ({ data, error: null });
const renderPage = () => render(
  <MemoryRouter initialEntries={['/class/c1/assignment/a1']}>
    <Routes><Route path="/class/:id/assignment/:aid" element={<AssignmentPage />} /></Routes>
  </MemoryRouter>,
);
const assignment = { id: 'a1', title: 'Build a page', instructions: 'Make a page about you', due_at: '2026-11-10T10:00:00Z', class_id: 'c1' };
const projects = [{ id: 'p9', name: 'Old free project', class_id: null }, { id: 'p1', name: 'My class page', class_id: 'c1' }];
const inSeconds = (s: number) => ({ endsAt: new Date(Date.now() + s * 1000).toISOString(), serverNow: new Date().toISOString() });
const insertArg = (t = 'submissions') => h.log.find(([tt, m]) => tt === t && m === 'insert')?.[2][0] as Record<string, unknown> | undefined;

beforeEach(() => {
  h.log = []; h.startTimed.mockReset(); h.upload.mockReset().mockResolvedValue({ error: null });
  h.tables = {
    assignments: ok(assignment), submissions: ok(null),
    coding_projects: (calls: [string, unknown[]][]) => (calls.some(([m]) => m === 'single') ? ok({ files: { html: '<h1>Hi</h1>' } }) : ok(projects)),
    feedback: ok([]), timed_sessions: ok([]),
  };
});

describe('AssignmentPage (coding space project)', () => {
  it('shows the instructions and deadline', async () => {
    renderPage();
    expect(await screen.findByText('Make a page about you')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Build a page' })).toBeInTheDocument();
    expect(screen.getByText(/Overdue by/)).toBeInTheDocument();
  });
  it('turns links in the instructions into safe clickable links', async () => {
    h.tables.assignments = ok({ ...assignment, instructions: 'Build it in https://www.tinkercad.com/circuits first' });
    renderPage();
    const a = await screen.findByRole('link', { name: 'https://www.tinkercad.com/circuits' });
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it("offers this class's projects first", async () => {
    renderPage();
    const select = await screen.findByLabelText('Project');
    expect([...(select as HTMLSelectElement).options].map((o) => o.text)).toEqual(['My class page', 'Old free project']);
  });
  it('hands in a copy of the chosen project', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(insertArg()).toBeDefined());
    expect(insertArg()).toEqual({ assignment_id: 'a1', student_id: 'u1', project_id: 'p1', files: { html: '<h1>Hi</h1>' } });
  });
  it('can hand in again before grading, and marks late work', async () => {
    h.tables.submissions = ok({ id: 's1', project_id: 'p1', submitted_at: '2026-11-11T09:00:00Z', grade: null, file_name: null, link_url: null });
    renderPage();
    expect(await screen.findByText(/\(late\)/)).toBeInTheDocument();
    expect(screen.getByText(/Waiting for your tutor/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Resubmit' }));
    await waitFor(() => expect(h.log.some(([t, m]) => t === 'submissions' && m === 'update')).toBe(true));
  });
  it('shows the grade and feedback, and no hand-in form once graded', async () => {
    h.tables.submissions = ok({ id: 's1', project_id: 'p1', submitted_at: '2026-11-09T09:00:00Z', grade: 88, file_name: null, link_url: null });
    h.tables.feedback = ok([{ body: 'Nice work, add a footer next time', created_at: '2026-11-10' }]);
    renderPage();
    expect(await screen.findByText('Grade 88 / 100')).toBeInTheDocument();
    expect(screen.getByText('Nice work, add a footer next time')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /submit/i })).not.toBeInTheDocument();
  });
  it('sends the learner to the coding space when there is nothing to hand in', async () => {
    h.tables.coding_projects = ok([]);
    renderPage();
    expect(await screen.findByText(/Save a project in the coding space first/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open coding space' })).toHaveAttribute('href', '/class/c1/work');
  });
  it('shows an error when handing in fails', async () => {
    h.tables.submissions = (calls: [string, unknown[]][]) => (calls.some(([m]) => m === 'insert') ? { data: null, error: { message: 'new row violates row-level security policy' } } : ok(null));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Submit' }));
    expect(await screen.findByText(/row-level security/)).toBeInTheDocument();
  });
});

describe('AssignmentPage (file hand-in: Scratch, Arduino, Java)', () => {
  beforeEach(() => { h.tables.assignments = ok({ ...assignment, kind: 'file' }); });
  const game = (name = 'my game.sb3') => new File(['x'], name);

  it('shows a file box instead of the project picker', async () => {
    renderPage();
    expect(await screen.findByLabelText('File to hand in')).toBeInTheDocument();
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument();
  });
  it("uploads into the learner's own folder, then records the file", async () => {
    renderPage();
    await userEvent.upload(await screen.findByLabelText('File to hand in'), game(), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(insertArg()).toBeDefined());
    const path = h.upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^c1\/a1\/u1\/[0-9a-f-]+-my_game\.sb3$/);
    expect(insertArg()).toMatchObject({ assignment_id: 'a1', student_id: 'u1', file_path: path, file_name: 'my game.sb3', files: {}, link_url: null, project_id: null });
  });
  it.each(['sketch.ino', 'Main.java'])('accepts %s', async (name) => {
    renderPage();
    await userEvent.upload(await screen.findByLabelText('File to hand in'), game(name), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(h.upload).toHaveBeenCalled());
  });
  it('blocks a file type that is not allowed, before uploading', async () => {
    renderPage();
    await userEvent.upload(await screen.findByLabelText('File to hand in'), game('page.html'), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText(/not allowed/)).toBeInTheDocument();
    expect(h.upload).not.toHaveBeenCalled();
  });
  it('asks for a file when none is chosen', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('Choose a file first.')).toBeInTheDocument();
  });
  it('does not record anything if the upload fails', async () => {
    h.upload.mockResolvedValue({ error: { message: 'Bucket not found' } });
    renderPage();
    await userEvent.upload(await screen.findByLabelText('File to hand in'), game(), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('Bucket not found')).toBeInTheDocument();
    expect(insertArg()).toBeUndefined();
  });
  it('shows the handed-in file name', async () => {
    h.tables.submissions = ok({ id: 's1', project_id: null, submitted_at: '2026-11-09T09:00:00Z', grade: null, file_name: 'game.sb3', link_url: null });
    renderPage();
    expect(await screen.findByText(/game\.sb3/)).toBeInTheDocument();
  });
});

describe('AssignmentPage (link hand-in: Tinkercad, Scratch share)', () => {
  beforeEach(() => { h.tables.assignments = ok({ ...assignment, kind: 'link' }); });

  it('hands in an https link', async () => {
    renderPage();
    await userEvent.type(await screen.findByLabelText('Link to hand in'), 'https://www.tinkercad.com/things/abc');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(insertArg()).toBeDefined());
    expect(insertArg()).toMatchObject({ link_url: 'https://www.tinkercad.com/things/abc', files: {}, file_path: null });
  });
  it.each(['http://example.com', 'javascript:alert(1)', 'not a link', ''])('refuses "%s"', async (bad) => {
    renderPage();
    const box = await screen.findByLabelText('Link to hand in');
    if (bad) await userEvent.type(box, bad);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('Paste a link that starts with https://')).toBeInTheDocument();
    expect(insertArg()).toBeUndefined();
  });
});

describe('AssignmentPage (timed work)', () => {
  beforeEach(() => { h.tables.assignments = ok({ ...assignment, time_limit_minutes: 60, due_at: null }); });

  it('hides the hand-in form until the learner starts the clock', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Start timed work' })).toBeInTheDocument();
    expect(screen.getByText('1 hour')).toBeInTheDocument();
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument();
    expect(h.startTimed).not.toHaveBeenCalled();
  });
  it('starts the clock, then shows the timer and the hand-in form', async () => {
    h.startTimed.mockResolvedValue(inSeconds(3600));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start timed work' }));
    expect(h.startTimed).toHaveBeenCalledWith('assignment', 'a1');
    expect(await screen.findByRole('timer')).toHaveTextContent(/(59:5\d|1:00:00)/);
    expect(screen.getByLabelText('Project')).toBeInTheDocument();
  });
  it('shows the server message if the clock cannot be started', async () => {
    h.startTimed.mockRejectedValue(new Error('You have already used your time for this. Ask your tutor.'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start timed work' }));
    expect(await screen.findByText(/already used your time/)).toBeInTheDocument();
  });
  it('resumes a running clock after a reload', async () => {
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: null }]);
    h.startTimed.mockResolvedValue(inSeconds(900));
    renderPage();
    expect(await screen.findByRole('timer')).toBeInTheDocument();
    expect(screen.getByLabelText('Project')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start timed work' })).not.toBeInTheDocument();
  });
  it('closes the form when the time is used up and nothing was handed in', async () => {
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: null }]);
    h.startTimed.mockRejectedValue(new Error('You have already used your time for this. Ask your tutor.'));
    renderPage();
    expect(await screen.findByText(/Your time for this work has ended/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start timed work' })).not.toBeInTheDocument();
  });
  it('closes the form by itself when the clock reaches zero', async () => {
    h.startTimed.mockResolvedValue(inSeconds(1));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start timed work' }));
    expect(await screen.findByLabelText('Project')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText('Project')).not.toBeInTheDocument(), { timeout: 4000 });
    expect(screen.getByText(/Your time for this work has ended/)).toBeInTheDocument();
  });
  it('does not offer a second go after handing in, unless the tutor allows a retry', async () => {
    h.tables.submissions = ok({ id: 's1', project_id: 'p1', submitted_at: '2026-11-09T09:00:00Z', grade: null, file_name: null, link_url: null });
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: '2026-11-09T09:00:00Z' }]);
    renderPage();
    expect(await screen.findByText(/Handed in/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resubmit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start timed work' })).not.toBeInTheDocument();
  });
  it('lets the learner start again once the tutor has cleared the old session', async () => {
    h.tables.submissions = ok({ id: 's1', project_id: 'p1', submitted_at: '2026-11-09T09:00:00Z', grade: null, file_name: null, link_url: null });
    h.tables.timed_sessions = ok([]);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Start timed work' })).toBeInTheDocument();
  });
});
