import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassSettings from './ClassSettings';
import type { ManagedClass } from './types';

const h = vi.hoisted(() => ({ result: { error: null } as unknown, log: [] as [string, unknown[]][] }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: () => chain(h.result, (m, a) => h.log.push([m, a])) } };
});

const cls: ManagedClass = { id: 'c1', name: 'CSS club', grade_level: 6, workspace_tabs: ['html', 'css', 'js'], workspace_html: '', announcement: 'Hello', class_codes: [], class_memberships: [], class_courses: [] };
const updateArg = () => h.log.find(([m]) => m === 'update')![1][0];
beforeEach(() => { h.log = []; h.result = { error: null }; });

describe('ClassSettings', () => {
  it('starts on the class current coding space', () => {
    render(<ClassSettings cls={{ ...cls, workspace_tabs: ['css'] }} onSaved={() => {}} />);
    expect(screen.getByLabelText('Coding space for learners')).toHaveValue('css');
    expect(screen.getByLabelText(/Page for learners to work on/)).toBeInTheDocument();
  });
  it('hides the page box when HTML is editable', () => {
    render(<ClassSettings cls={cls} onSaved={() => {}} />);
    expect(screen.queryByLabelText(/Page for learners to work on/)).not.toBeInTheDocument();
  });
  it('saves a CSS-only class with the page learners style', async () => {
    const onSaved = vi.fn();
    render(<ClassSettings cls={cls} onSaved={onSaved} />);
    await userEvent.selectOptions(screen.getByLabelText('Coding space for learners'), 'css');
    await userEvent.type(screen.getByLabelText(/Page for learners to work on/), '<h1>Style me</h1>');
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateArg()).toEqual({ name: 'CSS club', workspace_tabs: ['css'], workspace_html: '<h1>Style me</h1>', announcement: 'Hello' });
  });
  it('clears the fixed page when learners can edit HTML again', async () => {
    render(<ClassSettings cls={{ ...cls, workspace_tabs: ['css'], workspace_html: '<h1>old</h1>' }} onSaved={() => {}} />);
    await userEvent.selectOptions(screen.getByLabelText('Coding space for learners'), 'web');
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(h.log.length).toBeGreaterThan(0));
    expect(updateArg()).toMatchObject({ workspace_tabs: ['html', 'css', 'js'], workspace_html: '' });
  });
  it('shows an error and does not announce success if saving fails', async () => {
    h.result = { error: { message: 'permission denied' } };
    const onSaved = vi.fn();
    render(<ClassSettings cls={cls} onSaved={onSaved} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText('permission denied')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
