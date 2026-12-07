import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassQuizzes from './ClassQuizzes';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
const ok = (data: unknown) => ({ data, error: null });
beforeEach(() => { h.rpc.mockReset().mockResolvedValue({ data: 'q1', error: null }); h.tables = { quizzes: ok([]) }; window.confirm = vi.fn(() => true); });

const fillFirst = async () => {
  await userEvent.type(await screen.findByLabelText('Title'), 'Loops quiz');
  await userEvent.type(screen.getByLabelText('Question 1'), 'What is 1+1?');
  await userEvent.type(screen.getByLabelText('Option 1 of question 1'), '1');
  await userEvent.type(screen.getByLabelText('Option 2 of question 1'), '2');
};

describe('ClassQuizzes', () => {
  it('saves a quiz with the ticked correct answer', async () => {
    render(<ClassQuizzes classId="c1" />);
    await fillFirst();
    await userEvent.click(screen.getByLabelText('Correct answer 2 for question 1'));
    await userEvent.click(screen.getByRole('button', { name: 'Save quiz' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('save_quiz', { p_class: 'c1', p_title: 'Loops quiz', p_questions: [{ prompt: 'What is 1+1?', options: ['1', '2'], correct: 1 }], p_minutes: null, p_attempts: null }));
  });
  it('can hold several questions and remove one', async () => {
    render(<ClassQuizzes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add question' }));
    expect(screen.getByLabelText('Question 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove question 2' }));
    expect(screen.queryByLabelText('Question 2')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove question 1' })).toBeDisabled();
  });
  it('refuses a question with fewer than two options, without calling the server', async () => {
    render(<ClassQuizzes classId="c1" />);
    await userEvent.type(await screen.findByLabelText('Title'), 'Quiz');
    await userEvent.type(screen.getByLabelText('Question 1'), 'Only one option?');
    await userEvent.type(screen.getByLabelText('Option 1 of question 1'), 'yes');
    await userEvent.click(screen.getByRole('button', { name: 'Save quiz' }));
    expect(await screen.findByText(/Question 1 needs a question and at least two options/)).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('shows the server message if saving fails', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Not allowed' } });
    render(<ClassQuizzes classId="c1" />);
    await fillFirst();
    await userEvent.click(screen.getByRole('button', { name: 'Save quiz' }));
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
  });
  it('shows each learner best score and attempts', async () => {
    h.tables.quizzes = ok([{ id: 'q1', title: 'Loops quiz' }]);
    h.tables.quiz_attempts = ok([
      { student_id: 's1', score: 50, profiles: { display_name: 'Amina' } }, { student_id: 's1', score: 100, profiles: { display_name: 'Amina' } },
      { student_id: 's2', score: 0, profiles: { display_name: 'Brian' } },
    ]);
    render(<ClassQuizzes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Results for Loops quiz' }));
    const amina = (await screen.findByText('Amina')).closest('.row-item') as HTMLElement;
    expect(within(amina).getByText('Best 100%')).toBeInTheDocument();
    expect(within(amina).getByText('2 attempt(s)')).toBeInTheDocument();
    expect(screen.getByText('Best 0%')).toBeInTheDocument();
  });
});

describe('ClassQuizzes (CATs)', () => {
  it('saves a timed CAT with a time limit and one attempt', async () => {
    render(<ClassQuizzes classId="c1" />);
    await fillFirst();
    await userEvent.type(screen.getByLabelText(/Time limit in minutes/), '45');
    await userEvent.selectOptions(screen.getByLabelText('Attempts allowed'), '1');
    await userEvent.click(screen.getByRole('button', { name: 'Save quiz' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('save_quiz', expect.objectContaining({ p_minutes: 45, p_attempts: 1 })));
  });
  it.each(['0', '241', 'abc', '10 min', '-5'])('refuses a time limit of "%s", without calling the server', async (bad) => {
    render(<ClassQuizzes classId="c1" />);
    await fillFirst();
    await userEvent.type(screen.getByLabelText(/Time limit in minutes/), bad);
    await userEvent.click(screen.getByRole('button', { name: 'Save quiz' }));
    expect(await screen.findByText(/Time limit must be a whole number of minutes from 1 to 240/)).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('labels a timed quiz as a CAT and shows its attempts', async () => {
    h.tables.quizzes = ok([{ id: 'q1', title: 'CAT 1', time_limit_minutes: 90, max_attempts: 1 }, { id: 'q2', title: 'Practice', time_limit_minutes: null, max_attempts: null }]);
    render(<ClassQuizzes classId="c1" />);
    expect(await screen.findByText('CAT 1 hour 30 minutes')).toBeInTheDocument();
    expect(screen.getByText('1 attempt allowed')).toBeInTheDocument();
    expect(screen.getByText('Unlimited attempts')).toBeInTheDocument();
  });
  it('shows who started but did not submit, and lets the tutor give a retry', async () => {
    h.tables.quizzes = ok([{ id: 'q1', title: 'CAT 1', time_limit_minutes: 30, max_attempts: 1 }]);
    h.tables.quiz_attempts = ok([{ student_id: 's1', score: 70, profiles: { display_name: 'Amina' } }]);
    h.tables.timed_sessions = ok([{ student_id: 's1', submitted_at: '2026-11-20T10:00:00Z', profiles: { display_name: 'Amina' } }, { student_id: 's2', submitted_at: null, profiles: { display_name: 'Brian' } }]);
    render(<ClassQuizzes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Results for CAT 1' }));
    expect(await screen.findByText(/started, not submitted/)).toBeInTheDocument();
    h.rpc.mockResolvedValue({ data: null, error: null });
    await userEvent.click(screen.getByRole('button', { name: 'Allow retry for Brian' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('allow_retry', { p_kind: 'quiz', p_item: 'q1', p_student: 's2' }));
    expect(await screen.findByText('Brian can try again.')).toBeInTheDocument();
  });
  it('does not offer retries for an unlimited, untimed quiz', async () => {
    h.tables.quizzes = ok([{ id: 'q1', title: 'Practice', time_limit_minutes: null, max_attempts: null }]);
    h.tables.quiz_attempts = ok([{ student_id: 's1', score: 70, profiles: { display_name: 'Amina' } }]);
    render(<ClassQuizzes classId="c1" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Results for Practice' }));
    await screen.findByText('Amina');
    expect(screen.queryByRole('button', { name: /Allow retry/ })).not.toBeInTheDocument();
  });
});
