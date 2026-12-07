import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Login from './Login';

const signIn = vi.fn();
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ signIn, notice: '' }) }));

beforeEach(() => { signIn.mockReset(); localStorage.clear(); });

describe('Login', () => {
  it('shows the sign-in form without long explanations', () => {
    render(<Login />);
    expect(screen.getByText('Welcome back!')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });

  it('rejects a badly formed username without calling the server', async () => {
    render(<Login />);
    await userEvent.type(screen.getByLabelText('Username'), 'a b');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Username/);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('signs in with the username and password', async () => {
    signIn.mockResolvedValue(null);
    render(<Login />);
    await userEvent.type(screen.getByLabelText('Username'), 'amina.noor42');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(signIn).toHaveBeenCalledWith('amina.noor42', 'secret123', undefined);
  });

  it('shows the server error', async () => {
    signIn.mockResolvedValue('Wrong username or password.');
    render(<Login />);
    await userEvent.type(screen.getByLabelText('Username'), 'amina.noor42');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Wrong username or password.')).toBeInTheDocument();
  });

  it('adds a class code field and passes the code on', async () => {
    signIn.mockResolvedValue(null);
    render(<Login />);
    await userEvent.click(screen.getByRole('button', { name: 'Have a class code?' }));
    await userEvent.type(screen.getByLabelText('Class code'), 'k7qm-3xpd');
    await userEvent.type(screen.getByLabelText('Username'), 'amina.noor42');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Join class' }));
    expect(signIn).toHaveBeenCalledWith('amina.noor42', 'secret123', 'k7qm-3xpd');
  });

  it('rejects an implausible class code', async () => {
    render(<Login />);
    await userEvent.click(screen.getByRole('button', { name: 'Have a class code?' }));
    await userEvent.type(screen.getByLabelText('Class code'), 'ABC');
    await userEvent.type(screen.getByLabelText('Username'), 'amina.noor42');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Join class' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/class code/);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('toggles the password visibility', async () => {
    render(<Login />);
    await userEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  });

  it('shows the CodezAfrica logo', () => {
    render(<Login />);
    expect(screen.getByAltText('CodezAfrica')).toBeInTheDocument();
    expect(screen.queryByText(/BRAIN/i)).not.toBeInTheDocument();
  });
});
