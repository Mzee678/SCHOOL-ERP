import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CoursePage from './CoursePage';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => h.rpc(...a) } }));
vi.mock('./ClassLessons', () => ({ default: ({ classId, classTitle }: { classId: string; classTitle: string }) => <div>lessons for {classTitle} ({classId})</div> }));

const course = { slot_id: 'slot1', class_id: 'c1', class_name: 'Scratch Grade 7', school_name: 'Mary Hill School', course_id: 'k1', course_title: 'x', start_min: 960, end_min: 1020, code: 'HS5XCU', expires_at: '2026-12-16T15:00:00Z', joined: 3, class_size: 24 };
const live = (...c: unknown[]) => ({ data: c, error: null });
const renderAt = (path = '/course/slot1') => render(
  <MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/course/:slotId" element={<CoursePage />} /><Route path="/" element={<div>tutor home</div>} />
  </Routes></MemoryRouter>,
);

beforeEach(() => { h.rpc.mockReset(); h.rpc.mockResolvedValue(live(course)); vi.restoreAllMocks(); });

describe('CoursePage', () => {
  it('shows the running course, its code, and the lessons area for that class', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { name: 'Scratch Grade 7' })).toBeInTheDocument();
    expect(screen.getByText(/Mary Hill School · 16:00 to 17:00/)).toBeInTheDocument();
    expect(screen.getByText('HS5-XCU')).toBeInTheDocument();
    expect(screen.getByText('lessons for Scratch Grade 7 (c1)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Class page' })).toHaveAttribute('href', '/class/c1');
  });

  it('says when the course is not running now, and where it will be again', async () => {
    renderAt('/course/another-slot');
    expect(await screen.findByText('This course is not running now')).toBeInTheDocument();
    expect(screen.getByText(/appears on your dashboard again when its next time comes/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My classes' })).toHaveAttribute('href', '/');
    expect(screen.queryByText(/lessons for/)).not.toBeInTheDocument();
  });

  it('treats a class that has ended as not running', async () => {
    h.rpc.mockResolvedValue(live());
    renderAt();
    expect(await screen.findByText('This course is not running now')).toBeInTheDocument();
  });

  it('ends the class after confirming, then goes back to the dashboard', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    h.rpc.mockResolvedValueOnce(live(course)).mockResolvedValueOnce({ data: { ended: true }, error: null }).mockResolvedValue(live());
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'End class' }));
    expect(confirm).toHaveBeenCalled();
    expect(h.rpc).toHaveBeenCalledWith('end_class', { p_slot: 'slot1' });
    expect(await screen.findByText('tutor home')).toBeInTheDocument();
  });

  it('stays on the course if the tutor does not confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'End class' }));
    expect(h.rpc).not.toHaveBeenCalledWith('end_class', expect.anything());
    expect(screen.queryByText('tutor home')).not.toBeInTheDocument();
  });

  it('stays on the course and says why when ending fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    h.rpc.mockResolvedValueOnce(live(course)).mockResolvedValueOnce({ data: null, error: { message: 'This class has not started, or has already ended.' } });
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'End class' }));
    expect(await screen.findByText('This class has not started, or has already ended.')).toBeInTheDocument();
    expect(screen.queryByText('tutor home')).not.toBeInTheDocument();
  });

  it('explains when the course codes have not been set up', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Could not find the function public.my_live_courses without parameters in the schema cache' } });
    renderAt();
    expect(await screen.findByText(/011_lesson_codes\.sql/)).toBeInTheDocument();
  });
});
