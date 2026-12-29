import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Accounts from './Accounts';

const h = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>, rpc: vi.fn(), role: 'admin', createAccounts: vi.fn(), resetPassword: vi.fn(),
}));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
vi.mock('../../lib/api', () => ({ createAccounts: h.createAccounts, resetPassword: h.resetPassword }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'me', role: h.role, display_name: 'Boss' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const renderAt = (state?: unknown) => render(<MemoryRouter initialEntries={[{ pathname: '/accounts', state }]}><Accounts /></MemoryRouter>);

beforeEach(() => {
  h.role = 'admin';
  h.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  h.createAccounts.mockReset().mockResolvedValue([{ name: 'Amina Noor', username: 'amina.noor42', password: 'k7mq3xpd2a', ok: true }]);
  h.resetPassword.mockReset().mockResolvedValue('newpass1234');
  window.confirm = vi.fn(() => true);
  h.tables = {
    profiles: ok([
      { id: 'u1', username: 'amina.noor42', display_name: 'Amina Noor', role: 'learner', is_active: true, student_profiles: { grade_level: 6 } },
      { id: 'u2', username: 'karla', display_name: 'Karla Mwangi', role: 'tutor', is_active: false, student_profiles: null },
    ]),
    schools: ok([{ id: 's1', name: 'Green Hill' }]),
  };
});

describe('Accounts (admin)', () => {
  it('lists people with their grade and suspended state', async () => {
    renderAt();
    expect(await screen.findByLabelText('Grade for Amina Noor')).toHaveValue('6');
    expect(screen.getByText(/karla · tutor · suspended/)).toBeInTheDocument();
  });
  it('creates learners for the chosen school and shows each password once', async () => {
    renderAt();
    await userEvent.selectOptions(await screen.findByLabelText('School'), 's1');
    await userEvent.type(screen.getByLabelText(/One learner per line/), 'Amina Noor, 6');
    await userEvent.click(screen.getByRole('button', { name: 'Create accounts' }));
    await waitFor(() => expect(h.createAccounts).toHaveBeenCalledWith('learner', 's1', [{ name: 'Amina Noor', grade: 6 }]));
    expect(await screen.findByText('k7mq3xpd2a')).toBeInTheDocument();
    expect(screen.getByText('1 account(s) created.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download as CSV' })).toBeInTheDocument();
  });
  it('asks for a school before creating a learner', async () => {
    renderAt();
    await userEvent.type(await screen.findByLabelText(/One learner per line/), 'Amina Noor, 6');
    await userEvent.click(screen.getByRole('button', { name: 'Create accounts' }));
    expect(screen.getByText('Choose a school.')).toBeInTheDocument();
    expect(h.createAccounts).not.toHaveBeenCalled();
  });
  it('rejects a learner line without a grade, before calling the service', async () => {
    renderAt();
    await userEvent.selectOptions(await screen.findByLabelText('School'), 's1');
    await userEvent.type(screen.getByLabelText(/One learner per line/), 'Amina Noor');
    await userEvent.click(screen.getByRole('button', { name: 'Create accounts' }));
    expect(screen.getByText(/needs a name and a grade/)).toBeInTheDocument();
    expect(h.createAccounts).not.toHaveBeenCalled();
  });
  it('reports accounts that failed', async () => {
    h.createAccounts.mockResolvedValue([{ name: 'Amina Noor', ok: false, error: 'Choose a grade from 1 to 13' }]);
    renderAt({ role: 'tutor' });
    await userEvent.type(await screen.findByLabelText('One name per line'), 'Amina Noor');
    await userEvent.click(screen.getByRole('button', { name: 'Create accounts' }));
    expect(await screen.findByText('Amina Noor: Choose a grade from 1 to 13')).toBeInTheDocument();
    expect(screen.getByText('0 account(s) created, 1 failed.')).toBeInTheDocument();
  });
  it('shows the service error, for example when the function is not deployed', async () => {
    h.createAccounts.mockRejectedValue(new Error('The account service did not answer. Is the function deployed?'));
    renderAt({ role: 'tutor' });
    await userEvent.type(await screen.findByLabelText('One name per line'), 'Karla');
    await userEvent.click(screen.getByRole('button', { name: 'Create accounts' }));
    expect(await screen.findByText(/function deployed/)).toBeInTheDocument();
  });
  it('opens with the role and school chosen when coming from the Schools page', async () => {
    renderAt({ role: 'school', school: 's1' });
    expect(await screen.findByLabelText('Account type')).toHaveValue('school');
    await waitFor(() => expect(screen.getByLabelText('School')).toHaveValue('s1'));
  });
  it('changes a grade through the server function', async () => {
    renderAt();
    await userEvent.selectOptions(await screen.findByLabelText('Grade for Amina Noor'), '7');
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('set_student_grade', { p_student: 'u1', p_grade: 7 }));
    expect(await screen.findByText('Grade saved.')).toBeInTheDocument();
  });
  it('resets a password only after confirming, and shows the new one once', async () => {
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for Amina Noor' }));
    expect(await screen.findByText('newpass1234')).toBeInTheDocument();
    expect(h.resetPassword).toHaveBeenCalledWith('u1');
  });
  it('does not reset when the admin cancels', async () => {
    window.confirm = vi.fn(() => false);
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for Amina Noor' }));
    expect(h.resetPassword).not.toHaveBeenCalled();
  });
  it('suspends and activates', async () => {
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Suspend Amina Noor' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('admin_set_active', { p_user: 'u1', p_active: false }));
    await userEvent.click(screen.getByRole('button', { name: 'Activate Karla Mwangi' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('admin_set_active', { p_user: 'u2', p_active: true }));
  });
  it('filters by type', async () => {
    renderAt();
    await screen.findByText('Amina Noor', { selector: 'b' });
    await userEvent.selectOptions(screen.getByLabelText('Filter'), 'tutor');
    expect(screen.queryByText('Amina Noor', { selector: 'b' })).not.toBeInTheDocument();
    expect(screen.getByText('Karla Mwangi', { selector: 'b' })).toBeInTheDocument();
  });
});

describe('Accounts (school administrator)', () => {
  beforeEach(() => { h.role = 'school'; });
  it('can only create learners and tutors, and has no school picker or suspend button', async () => {
    renderAt();
    const type = await screen.findByLabelText('Account type');
    expect([...(type as HTMLSelectElement).options].map((o) => o.value)).toEqual(['learner', 'tutor']);
    expect(screen.queryByLabelText('School')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Suspend/ })).not.toBeInTheDocument();
  });
  it('creates learners without choosing a school (the server uses their own)', async () => {
    renderAt();
    await userEvent.type(await screen.findByLabelText(/One learner per line/), 'Amina Noor, 6');
    await userEvent.click(screen.getByRole('button', { name: 'Create accounts' }));
    await waitFor(() => expect(h.createAccounts).toHaveBeenCalledWith('learner', null, [{ name: 'Amina Noor', grade: 6 }]));
  });
});

describe('Accounts filters from the address', () => {
  const renderUrl = (url: string) => render(<MemoryRouter initialEntries={[url]}><Accounts /></MemoryRouter>);
  const people = () => document.querySelectorAll('.row-item');

  it('shows only tutors for ?role=tutor, as when the Tutors number is clicked', async () => {
    renderUrl('/accounts?role=tutor');
    expect(await screen.findByText('Karla Mwangi')).toBeInTheDocument();
    expect(screen.queryByText('Amina Noor')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Filter')).toHaveValue('tutor');
  });

  it('shows only active accounts for ?status=active', async () => {
    renderUrl('/accounts?status=active');
    expect(await screen.findByText('Amina Noor')).toBeInTheDocument();
    expect(screen.queryByText('Karla Mwangi')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('active');
  });

  it('shows only suspended accounts for ?status=inactive', async () => {
    renderUrl('/accounts?status=inactive');
    expect(await screen.findByText('Karla Mwangi')).toBeInTheDocument();
    expect(screen.queryByText('Amina Noor')).not.toBeInTheDocument();
  });

  it('searches names and usernames for ?q=, as when a search result is clicked', async () => {
    renderUrl('/accounts?q=noor42');
    expect(await screen.findByText('Amina Noor')).toBeInTheDocument();
    expect(screen.queryByText('Karla Mwangi')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search people' })).toHaveValue('noor42');
  });

  it('uses every filter together, not one at a time', async () => {
    renderUrl('/accounts?role=learner&status=inactive');
    expect(await screen.findByText('Nobody matches these filters.')).toBeInTheDocument();
    expect(people()).toHaveLength(0);
    expect(screen.getByText(/0 accounts match/)).toHaveTextContent('0 accounts match · Learners · Suspended');
  });

  it('says how many accounts match', async () => {
    renderUrl('/accounts?role=tutor');
    await screen.findByText('Karla Mwangi');
    expect(screen.getByText(/1 account matches/)).toHaveTextContent('1 account matches · Tutors');
  });

  it('changes the list when a filter is chosen, and can clear them all', async () => {
    renderUrl('/accounts');
    await screen.findByText('Amina Noor');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'active');
    expect(screen.queryByText('Karla Mwangi')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Karla Mwangi')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('');
  });

  it('narrows the list as you type', async () => {
    renderUrl('/accounts');
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search people' }), 'karla');
    expect(screen.getByText('Karla Mwangi')).toBeInTheDocument();
    expect(screen.queryByText('Amina Noor')).not.toBeInTheDocument();
  });

  it('ignores a role or status that does not exist', async () => {
    renderUrl('/accounts?role=wizard&status=maybe');
    expect(await screen.findByText('Amina Noor')).toBeInTheDocument();
    expect(screen.getByText('Karla Mwangi')).toBeInTheDocument();
  });

  it('does not let a school administrator filter to roles they cannot see', async () => {
    h.role = 'school';
    renderUrl('/accounts?role=school');
    expect(await screen.findByText('Amina Noor')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter')).toHaveValue('');
  });
});

