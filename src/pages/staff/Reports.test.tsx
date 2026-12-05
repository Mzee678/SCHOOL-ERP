import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Reports from './Reports';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, download: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }) } };
});
vi.mock('../../lib/download', () => ({ downloadText: h.download }));
const ok = (data: unknown) => ({ data, error: null });

beforeEach(() => {
  h.download.mockReset();
  h.tables = {
    classes: ok([{ id: 'c1', name: 'Grade 6 Python', profiles: { display_name: 'Karla' }, class_memberships: [{}, {}, {}] }, { id: 'c2', name: 'Web club', profiles: { display_name: 'Peter' }, class_memberships: [] }]),
    assignments: ok([{ id: 'a1', class_id: 'c1' }]),
    submissions: ok([{ assignment_id: 'a1', grade: 70 }, { assignment_id: 'a1', grade: 90 }]),
    attendance: ok([{ class_id: 'c1', status: 'present' }, { class_id: 'c1', status: 'absent' }]),
    quizzes: ok([{ id: 'q1', class_id: 'c1' }]),
    quiz_attempts: ok([{ quiz_id: 'q1', score: 60 }, { quiz_id: 'q1', score: 100 }]),
  };
});

describe('Reports', () => {
  it('shows grades, attendance and quiz averages per class', async () => {
    render(<Reports />);
    const row = (await screen.findByText('Grade 6 Python')).closest('tr') as HTMLElement;
    expect(row).toHaveTextContent('Karla');
    expect(row).toHaveTextContent('80/100');
    expect(row).toHaveTextContent('50%');
    expect(row).toHaveTextContent('80%');
  });
  it('shows a dash where there is no data yet', async () => {
    render(<Reports />);
    const row = (await screen.findByText('Web club')).closest('tr') as HTMLElement;
    expect(row.textContent).toMatch(/Peter0\d?-?/);
    expect(row.textContent?.match(/-/g)?.length).toBe(3);
  });
  it('downloads the report as CSV', async () => {
    render(<Reports />);
    await userEvent.click(await screen.findByRole('button', { name: 'Download as CSV' }));
    expect(h.download).toHaveBeenCalledWith('class-report.csv', expect.stringContaining('"Grade 6 Python","Karla","3","1","80","50","80"'));
  });
  it('shows an error if the data cannot be loaded', async () => {
    h.tables.classes = { data: null, error: { message: 'permission denied' } };
    render(<Reports />);
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
  });
});
