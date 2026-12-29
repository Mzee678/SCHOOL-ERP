import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfileMenu, { initialsOf } from './ProfileMenu';

const h = vi.hoisted(() => ({ role: 'admin', signOut: vi.fn() }));
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'me', role: h.role, display_name: 'Amina Noor' }, signOut: h.signOut }) }));

beforeEach(() => { h.role = 'admin'; h.signOut.mockReset().mockResolvedValue(undefined); localStorage.clear(); document.documentElement.removeAttribute('data-theme'); });

describe('initialsOf', () => {
  it('takes the first letter of the first two words', () => {
    expect(initialsOf('Amina Noor')).toBe('AN');
    expect(initialsOf('karla')).toBe('K');
    expect(initialsOf('Mary Jane Watson')).toBe('MJ');
    expect(initialsOf('  spaced   out ')).toBe('SO');
    expect(initialsOf('')).toBe('?');
  });
});

describe('ProfileMenu', () => {
  it('starts closed, with the name on the button', () => {
    render(<ProfileMenu />);
    expect(screen.getByRole('button', { name: 'Account menu for Amina Noor' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows who is signed in and their role when opened', async () => {
    render(<ProfileMenu />);
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    const menu = screen.getByRole('menu');
    expect(menu).toHaveTextContent('Amina Noor');
    expect(menu).toHaveTextContent('Platform administrator');
  });

  it('calls a school administrator by that name', async () => {
    h.role = 'school';
    render(<ProfileMenu />);
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    expect(screen.getByRole('menu')).toHaveTextContent('School administrator');
  });

  it('switches to dark mode and back', async () => {
    render(<ProfileMenu />);
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    expect(screen.getByRole('menuitem', { name: 'Light mode' })).toBeInTheDocument();
  });

  it('signs out', async () => {
    render(<ProfileMenu />);
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(h.signOut).toHaveBeenCalled();
  });

  it('closes on Escape and when clicking elsewhere', async () => {
    render(<div><ProfileMenu /><button type="button">elsewhere</button></div>);
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
    await userEvent.click(screen.getByRole('button', { name: 'elsewhere' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
