import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import QuizPage from './QuizPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn(), startTimed: vi.fn(), asked: [] as string[] }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => { h.asked.push(t); return chain(h.tables[t] ?? { data: [], error: null }); }, rpc: h.rpc } };
});
vi.mock('../../lib/api', () => ({ startTimed: h.startTimed }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));

const ok = (data: unknown) => ({ data, error: null });
const renderPage = () => render(
  <MemoryRouter initialEntries={['/class/c1/quiz/z1']}>
    <Routes><Route path="/class/:id/quiz/:qid" element={<QuizPage />} /></Routes>
  </MemoryRouter>,
);
const questions = ok([
  { id: 'q1', position: 0, prompt: 'What is 1+1?', options: ['1', '2', '3'] },
  { id: 'q2', position: 1, prompt: 'What is 2+2?', options: ['4', '5'] },
]);
const inSeconds = (s: number) => ({ endsAt: new Date(Date.now() + s * 1000).toISOString(), serverNow: new Date().toISOString() });
const timedQuiz = (extra: Record<string, unknown> = {}) => ok({ id: 'z1', title: 'CAT 1', time_limit_minutes: 30, max_attempts: 1, ...extra });

beforeEach(() => {
  h.rpc.mockReset(); h.startTimed.mockReset(); h.asked = [];
  h.tables = { quizzes: ok({ id: 'z1', title: 'Loops quiz' }), quiz_questions: questions, quiz_attempts: ok([{ score: 50 }, { score: 100 }]), timed_sessions: ok([]) };
});

describe('QuizPage (untimed)', () => {
  it('shows the questions and the best previous score', async () => {
    renderPage();
    expect(await screen.findByText(/What is 1\+1\?/)).toBeInTheDocument();
    expect(screen.getByText(/What is 2\+2\?/)).toBeInTheDocument();
    expect(screen.getByText(/Best score 100% · 2 attempt\(s\)/)).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });
  it('sends the chosen answers in order', async () => {
    h.rpc.mockResolvedValue({ data: { score: 100, correct: 2, total: 2 }, error: null });
    renderPage();
    await screen.findByText(/What is 1\+1\?/);
    await userEvent.click(screen.getByLabelText('2'));
    await userEvent.click(screen.getByLabelText('4'));
    await userEvent.click(screen.getByRole('button', { name: 'Submit answers' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('submit_quiz', { p_quiz: 'z1', p_answers: [1, 0] }));
    expect(await screen.findByText('100%')).toBeInTheDocument();
    expect(screen.getByText('2 of 2 correct')).toBeInTheDocument();
  });
  it('sends -1 for a question left blank', async () => {
    h.rpc.mockResolvedValue({ data: { score: 0, correct: 0, total: 2 }, error: null });
    renderPage();
    await screen.findByText(/What is 1\+1\?/);
    await userEvent.click(screen.getByLabelText('5'));
    await userEvent.click(screen.getByRole('button', { name: 'Submit answers' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('submit_quiz', { p_quiz: 'z1', p_answers: [-1, 1] }));
  });
  it('locks the answers after submitting', async () => {
    h.rpc.mockResolvedValue({ data: { score: 50, correct: 1, total: 2 }, error: null });
    renderPage();
    await screen.findByText(/What is 1\+1\?/);
    await userEvent.click(screen.getByRole('button', { name: 'Submit answers' }));
    await screen.findByText('50%');
    expect(screen.getByLabelText('1')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Submit answers' })).not.toBeInTheDocument();
  });
  it('shows an error and keeps the form when submitting fails', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Quiz not found' } });
    renderPage();
    await screen.findByText(/What is 1\+1\?/);
    await userEvent.click(screen.getByRole('button', { name: 'Submit answers' }));
    expect(await screen.findByText('Quiz not found')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit answers' })).toBeEnabled();
  });
  it('never receives the right answers from the server', async () => {
    renderPage();
    await screen.findByText(/What is 1\+1\?/);
    expect(document.body.textContent).not.toMatch(/correct_index/);
  });
});

describe('QuizPage (timed CAT)', () => {
  beforeEach(() => { h.tables.quizzes = timedQuiz(); h.tables.quiz_attempts = ok([]); });

  it('explains the rules and does not ask for the questions before the learner starts', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Start CAT' })).toBeInTheDocument();
    expect(screen.getByText('30 minutes')).toBeInTheDocument();
    expect(screen.getByText('Attempts used: 0 of 1.')).toBeInTheDocument();
    expect(screen.queryByText(/What is 1\+1\?/)).not.toBeInTheDocument();
    expect(h.asked).not.toContain('quiz_questions');
    expect(h.startTimed).not.toHaveBeenCalled();
  });
  it('starts the server clock, then shows the questions and a running timer', async () => {
    h.startTimed.mockResolvedValue(inSeconds(1800));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start CAT' }));
    expect(h.startTimed).toHaveBeenCalledWith('quiz', 'z1');
    expect(await screen.findByText(/What is 1\+1\?/)).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent(/^Time left(29:5\d|30:00)$/);
  });
  it('sends the answers automatically when the time runs out', async () => {
    h.startTimed.mockResolvedValue(inSeconds(1));
    h.rpc.mockResolvedValue({ data: { score: 50, correct: 1, total: 2 }, error: null });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start CAT' }));
    await userEvent.click(await screen.findByLabelText('2'));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('submit_quiz', { p_quiz: 'z1', p_answers: [1, -1] }), { timeout: 4000 });
    expect(await screen.findByText('Submitted. Your score')).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });
  it('submits by hand before the time is up, and the answers lock', async () => {
    h.startTimed.mockResolvedValue(inSeconds(1800));
    h.rpc.mockResolvedValue({ data: { score: 100, correct: 2, total: 2 }, error: null });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start CAT' }));
    await userEvent.click(await screen.findByLabelText('2'));
    await userEvent.click(screen.getByRole('button', { name: 'Submit answers' }));
    expect(await screen.findByText('100%')).toBeInTheDocument();
    expect(screen.getByLabelText('1')).toBeDisabled();
  });
  it('shows the server message when no attempts are left', async () => {
    h.startTimed.mockRejectedValue(new Error('No attempts left. Ask your tutor.'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start CAT' }));
    expect(await screen.findByText('No attempts left. Ask your tutor.')).toBeInTheDocument();
    expect(screen.queryByText(/What is 1\+1\?/)).not.toBeInTheDocument();
  });
  it('hides the Start button once the attempts are used up', async () => {
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: '2026-11-20T10:00:00Z' }]);
    renderPage();
    expect(await screen.findByText('No attempts left. Ask your tutor.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start CAT' })).not.toBeInTheDocument();
  });
  it('resumes a clock that is already running after a reload, without a button press', async () => {
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: null }]);
    h.startTimed.mockResolvedValue(inSeconds(600));
    renderPage();
    expect(await screen.findByText(/What is 1\+1\?/)).toBeInTheDocument();
    expect(h.startTimed).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Start CAT' })).not.toBeInTheDocument();
  });
  it('says time has ended when the clock cannot be resumed', async () => {
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: null }]);
    h.startTimed.mockRejectedValue(new Error('No attempts left. Ask your tutor.'));
    renderPage();
    expect(await screen.findByText(/Your time for this CAT has ended/)).toBeInTheDocument();
    expect(screen.queryByText(/What is 1\+1\?/)).not.toBeInTheDocument();
  });
  it('shows that time is up if the server refuses a very late submission', async () => {
    h.startTimed.mockResolvedValue(inSeconds(1800));
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Time is up. Ask your tutor if you need another try.' } });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Start CAT' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Submit answers' }));
    expect(await screen.findByText(/Time is up/)).toBeInTheDocument();
    expect(await screen.findByText(/Your time for this CAT has ended/)).toBeInTheDocument();
  });
  it('allows several tries when the tutor set no limit', async () => {
    h.tables.quizzes = timedQuiz({ max_attempts: null });
    h.tables.timed_sessions = ok([{ id: 's1', submitted_at: 'x' }, { id: 's2', submitted_at: 'y' }]);
    renderPage();
    expect(await screen.findByText('You can try this more than once.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start CAT' })).toBeInTheDocument();
  });
});

describe('QuizPage layout', () => {
  const submitAll = async () => {
    h.rpc.mockResolvedValue({ data: { score: 50, correct: 1, total: 2 }, error: null });
    await userEvent.click(await screen.findByLabelText('2'));
    await userEvent.click(screen.getByLabelText('4'));
    await userEvent.click(screen.getByRole('button', { name: 'Submit answers' }));
  };

  it('keeps each question in the same box as its answers', async () => {
    const { container } = renderPage();
    const box = await screen.findByRole('group', { name: /1\. What is 1\+1\?/ });
    expect(box.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    expect(box).toHaveTextContent('What is 1+1?');
    expect(container.querySelector('fieldset, legend')).toBeNull();
  });

  it('has a single Back to class button, even after submitting', async () => {
    renderPage();
    await submitAll();
    await screen.findByText(/1 of 2 correct/);
    expect(screen.getAllByRole('link', { name: /Back to class/ })).toHaveLength(1);
  });

  it('shows the score above the questions so it never sits under a button', async () => {
    renderPage();
    await submitAll();
    const score = await screen.findByRole('status');
    expect(score).toHaveTextContent('50%');
    expect(score).toHaveTextContent('1 of 2 correct');
    expect(score.compareDocumentPosition(screen.getByRole('group', { name: /What is 1\+1/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

