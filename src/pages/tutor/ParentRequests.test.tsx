import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ParentRequests from './ParentRequests';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
const req = { family_id: 'f1', student_id: 's1', family: { display_name: 'Mary James', username: 'mary' }, student: { display_name: 'Oliver James', username: 'oliver' } };
beforeEach(() => { h.rpc.mockReset().mockResolvedValue({ data: null, error: null }); h.tables = { family_links: { data: [req], error: null } }; });

describe('ParentRequests', () => {
  it('names the parent and the child', async () => {
    render(<ParentRequests />);
    expect(await screen.findByText('Mary James')).toBeInTheDocument();
    expect(screen.getByText('Oliver James')).toBeInTheDocument();
  });
  it('approves a link', async () => {
    render(<ParentRequests />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Mary James' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('set_link_status', { p_family: 'f1', p_student: 's1', p_status: 'approved' }));
    expect(await screen.findByText('Parent linked.')).toBeInTheDocument();
  });
  it('declines a link', async () => {
    render(<ParentRequests />);
    await userEvent.click(await screen.findByRole('button', { name: 'Decline Mary James' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('set_link_status', { p_family: 'f1', p_student: 's1', p_status: 'revoked' }));
  });
  it('shows nothing at all when there are no requests', async () => {
    h.tables.family_links = { data: [], error: null };
    const { container } = render(<ParentRequests />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
  it('shows the server message when approving fails', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Not allowed' } });
    render(<ParentRequests />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Mary James' }));
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
  });
});
