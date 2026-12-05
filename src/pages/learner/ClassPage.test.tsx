import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ClassPage from './ClassPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown> }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), storage: { from: () => ({ createSignedUrl: vi.fn() }) } } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));

const ok = (data: unknown) => ({ data, error: null });
const renderPage = () => render(
  <MemoryRouter initialEntries={['/class/c1']}><Routes><Route path="/class/:id" element={<ClassPage />} /></Routes></MemoryRouter>,
);

beforeEach(() => {
  h.tables = {
    classes: ok({ id: 'c1', name: 'Grade 6 Python', announcement: 'Welcome to class!', workspace_tabs: ['html', 'css'], schools: { name: 'Demo School' }, profiles: { display_name: 'Karla' } }),
    class_notes: ok([{ id: 'n1', title: 'Week 1 notes', body: 'Read chapter 1', file_path: 'c1/a.pdf', file_name: 'a.pdf', created_at: '2026-11-01T10:00:00Z' }]),
    assignments: ok([{ id: 'a1', title: 'Build a page', due_at: null }, { id: 'a2', title: 'Loops', due_at: null, time_limit_minutes: 45 }]),
    submissions: ok([{ assignment_id: 'a1', grade: 88 }, { assignment_id: 'a2', grade: null }]),
    class_courses: ok([{ courses: { id: 'k1', title: 'Python basics', lessons: [{ id: 'l1' }, { id: 'l2' }] } }]),
    progress_records: ok([{ lesson_id: 'l1' }]),
    quizzes: ok([{ id: 'z1', title: 'Loops quiz', time_limit_minutes: 30, max_attempts: 1 }]),
    quiz_attempts: ok([{ quiz_id: 'z1', score: 50 }, { quiz_id: 'z1', score: 100 }]),
  };
});

describe('ClassPage', () => {
  it('shows the tutor, school and announcement', async () => {
    renderPage();
    expect(await screen.findByText('Grade 6 Python')).toBeInTheDocument();
    expect(screen.getByText(/Tutor Karla/)).toHaveTextContent('Demo School');
    expect(screen.getByText('Welcome to class!')).toBeInTheDocument();
  });
  it('lists only the code types the tutor allowed and links to the coding space', async () => {
    renderPage();
    await screen.findByText('Grade 6 Python');
    expect(screen.getByText('HTML')).toBeInTheDocument();
    expect(screen.getByText('CSS')).toBeInTheDocument();
    expect(screen.queryByText('JavaScript')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Web space' })).toHaveAttribute('href', '/class/c1/work');
  });
  it('shows grades, handed-in status, best quiz score and course progress', async () => {
    renderPage();
    expect(await screen.findByText(/Graded 88\/100/)).toBeInTheDocument();
    expect(screen.getByText(/Handed in/)).toBeInTheDocument();
    expect(screen.getByText('Best score 100%')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 lessons')).toBeInTheDocument();
  });
  it('links to each assignment and quiz', async () => {
    renderPage();
    await screen.findByText('Grade 6 Python');
    const open = screen.getAllByRole('link', { name: 'Open' }).map((l) => l.getAttribute('href'));
    expect(open).toEqual(['/class/c1/assignment/a1', '/class/c1/assignment/a2']);
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/class/c1/quiz/z1');
    expect(screen.getByRole('link', { name: 'Open my courses' })).toHaveAttribute('href', '/courses');
  });
  it('offers a download for notes with a file', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Download' })).toBeInTheDocument();
    expect(screen.getByText('Read chapter 1')).toBeInTheDocument();
  });
  it('shows an error when the class cannot be loaded', async () => {
    h.tables.classes = { data: null, error: { message: 'column classes.announcement does not exist' } };
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(/does not exist/);
  });

  it('marks timed assignments and CATs so learners know before they open them', async () => {
    renderPage();
    expect(await screen.findByText('Timed 45 min')).toBeInTheDocument();
    expect(screen.getByText('CAT · 30 min')).toBeInTheDocument();
  });

  it('lists the coding spaces the tutor chose, each with its own link', async () => {
    h.tables.classes = ok({ id: 'c1', name: 'Grade 6 Python', announcement: '', workspace_tabs: ['html'], tools: ['builtin', 'java', 'scratch', 'wokwi'], schools: null, profiles: { display_name: 'Karla' } });
    renderPage();
    await screen.findByText('Grade 6 Python');
    expect(screen.getByRole('link', { name: 'Open Web space' })).toHaveAttribute('href', '/class/c1/work');
    expect(screen.getByRole('link', { name: 'Open Java' })).toHaveAttribute('href', '/class/c1/tool/java');
    expect(screen.getByRole('link', { name: 'Open Scratch' })).toHaveAttribute('href', '/class/c1/tool/scratch');
    expect(screen.getByRole('link', { name: 'Open Arduino simulator (Wokwi)' })).toHaveAttribute('href', '/class/c1/tool/wokwi');
    expect(screen.queryByRole('link', { name: 'Open Python' })).not.toBeInTheDocument();
  });
  it('shows only the web space when the tutor has not chosen anything else', async () => {
    renderPage();
    await screen.findByText('Grade 6 Python');
    expect(screen.getAllByRole('link', { name: /^Open (Web space|Java|Scratch|Python)/ })).toHaveLength(1);
  });
});
