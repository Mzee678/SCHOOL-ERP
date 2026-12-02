import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationBell from './NotificationBell';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][] }));
vi.mock('../lib/supabase', async () => {
  const { chain } = await import('../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])) } };
});
const ok = (data: unknown) => ({ data, error: null });
const items = [
  { id: 'n1', title: 'Your work was graded', body: 'Build a page: 88/100', read_at: null, created_at: '2026-11-10T10:00:00Z' },
  { id: 'n2', title: 'New assignment', body: 'Loops', read_at: null, created_at: '2026-11-09T10:00:00Z' },
  { id: 'n3', title: 'Old news', body: null, read_at: '2026-11-01T10:00:00Z', created_at: '2026-11-01T09:00:00Z' },
];
const bell = () => render(<NotificationBell uid="u1" buttonClass="btn" showLabel />);
beforeEach(() => { h.log = []; h.tables = { notifications: ok(items) }; });

describe('NotificationBell', () => {
  it('shows how many are unread', async () => {
    bell();
    expect(await screen.findByTestId('unread-count')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
  });
  it('shows no badge when everything is read', async () => {
    h.tables.notifications = ok([items[2]]);
    bell();
    await screen.findByRole('button', { name: 'Notifications' });
    expect(screen.queryByTestId('unread-count')).not.toBeInTheDocument();
  });
  it('opens the list and marks the unread ones as read', async () => {
    bell();
    await userEvent.click(await screen.findByRole('button', { name: /Notifications, 2 unread/ }));
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('Build a page: 88/100')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('unread-count')).not.toBeInTheDocument());
    const update = h.log.find(([t, m]) => t === 'notifications' && m === 'update')!;
    expect(update[2][0]).toHaveProperty('read_at');
    expect(h.log.find(([, m]) => m === 'in')![2]).toEqual(['id', ['n1', 'n2']]);
  });
  it('says so when there is nothing', async () => {
    h.tables.notifications = ok([]);
    bell();
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications' }));
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument();
  });
  it('closes again', async () => {
    bell();
    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
