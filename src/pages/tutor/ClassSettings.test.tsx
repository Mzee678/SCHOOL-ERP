import { render, screen, waitFor, within } from '@testing-library/react';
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
    expect(screen.getByLabelText(/What learners can write in the Web space/)).toHaveValue('css');
    expect(screen.getByLabelText(/Page for learners to work on/)).toBeInTheDocument();
  });
  it('hides the page box when HTML is editable', () => {
    render(<ClassSettings cls={cls} onSaved={() => {}} />);
    expect(screen.queryByLabelText(/Page for learners to work on/)).not.toBeInTheDocument();
  });
  it('saves a CSS-only class with the page learners style', async () => {
    const onSaved = vi.fn();
    render(<ClassSettings cls={cls} onSaved={onSaved} />);
    await userEvent.selectOptions(screen.getByLabelText(/What learners can write in the Web space/), 'css');
    await userEvent.type(screen.getByLabelText(/Page for learners to work on/), '<h1>Style me</h1>');
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateArg()).toEqual({ name: 'CSS club', workspace_tabs: ['css'], workspace_html: '<h1>Style me</h1>', announcement: 'Hello', tools: ['builtin'] });
  });
  it('clears the fixed page when learners can edit HTML again', async () => {
    render(<ClassSettings cls={{ ...cls, workspace_tabs: ['css'], workspace_html: '<h1>old</h1>' }} onSaved={() => {}} />);
    await userEvent.selectOptions(screen.getByLabelText(/What learners can write in the Web space/), 'web');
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

describe('ClassSettings (coding spaces)', () => {
  const group = () => screen.getByRole('group', { name: 'Coding spaces for this class' });
  const box = (name: string) => within(group()).getByRole('checkbox', { name: new RegExp(`^${name}`) });

  it('lists every coding space and starts with the ones the class already has', () => {
    render(<ClassSettings cls={{ ...cls, tools: ['builtin', 'java'] }} onSaved={() => {}} />);
    expect(within(group()).getAllByRole('checkbox')).toHaveLength(9);
    expect(box('Web space')).toBeChecked();
    expect(box('Java')).toBeChecked();
    expect(box('Scratch')).not.toBeChecked();
  });
  it('treats a class with no saved tools as having the web space only', () => {
    render(<ClassSettings cls={cls} onSaved={() => {}} />);
    expect(box('Web space')).toBeChecked();
    expect(within(group()).getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked)).toHaveLength(1);
  });
  it('saves the chosen tools in catalogue order', async () => {
    render(<ClassSettings cls={cls} onSaved={() => {}} />);
    await userEvent.click(box('Arduino simulator'));
    await userEvent.click(box('Scratch'));
    await userEvent.click(box('Java'));
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(h.log.length).toBeGreaterThan(0));
    expect(updateArg()).toMatchObject({ tools: ['builtin', 'java', 'scratch', 'wokwi'] });
  });
  it('never lets the last coding space be switched off', async () => {
    render(<ClassSettings cls={cls} onSaved={() => {}} />);
    await userEvent.click(box('Web space'));
    expect(box('Web space')).toBeChecked();
    await userEvent.click(box('Scratch'));
    await userEvent.click(box('Web space'));
    expect(box('Web space')).not.toBeChecked();
    await userEvent.click(box('Scratch'));
    expect(box('Scratch')).toBeChecked();
  });
  it('hides the web space options when the web space is switched off', async () => {
    render(<ClassSettings cls={{ ...cls, tools: ['builtin', 'scratch'] }} onSaved={() => {}} />);
    expect(screen.getByLabelText(/What learners can write in the Web space/)).toBeInTheDocument();
    await userEvent.click(box('Web space'));
    expect(screen.queryByLabelText(/What learners can write in the Web space/)).not.toBeInTheDocument();
  });
  it('explains which tools open in their own tab', () => {
    render(<ClassSettings cls={cls} onSaved={() => {}} />);
    expect(screen.getByText(/cannot run inside another website/)).toBeInTheDocument();
  });
});
