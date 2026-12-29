import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Shell from './Shell';

const h = vi.hoisted(() => ({ role: 'admin' }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'me', role: h.role, display_name: 'Amina Noor' }, signOut: vi.fn() }) }));
vi.mock('./NotificationBell', () => ({ default: () => <button type="button">Notifications</button> }));
vi.mock('../lib/supabase', () => ({ supabase: { from: () => ({}) } }));

const renderShell = () => render(<MemoryRouter><Routes><Route element={<Shell />}><Route index element={<div>page content</div>} /></Route></Routes></MemoryRouter>);

describe('Shell', () => {
  it('gives the platform administrator the search and account menu above the page', () => {
    h.role = 'admin';
    renderShell();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search learners, tutors, schools, classes');
    expect(screen.getByRole('button', { name: 'Account menu for Amina Noor' })).toBeInTheDocument();
    expect(screen.getByText('page content')).toBeInTheDocument();
  });

  it('gives a school administrator the same bar, without searching schools', () => {
    h.role = 'school';
    renderShell();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search learners, tutors, classes');
  });

  it.each(['tutor', 'learner', 'family'])('does not add the bar for a %s', (role) => {
    h.role = role;
    renderShell();
    expect(screen.queryByRole('searchbox', { name: 'Search' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Account menu/ })).not.toBeInTheDocument();
    expect(screen.getByText('page content')).toBeInTheDocument();
  });

  it('keeps every existing navigation item for the administrator', () => {
    h.role = 'admin';
    renderShell();
    for (const name of ['Overview', 'Schools', 'Accounts', 'Classes', 'Reports']) expect(screen.getByRole('link', { name })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse or expand the side panel' })).toBeInTheDocument();
  });
});
