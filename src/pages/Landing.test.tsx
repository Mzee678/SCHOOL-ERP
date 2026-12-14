import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Landing from './Landing';
import { COURSES, filterCourses } from '../lib/landing';

const renderPage = () => render(<MemoryRouter><Landing /></MemoryRouter>);

beforeEach(() => localStorage.clear());

describe('filterCourses', () => {
  it('returns every course for an empty search', () => {
    expect(filterCourses('')).toHaveLength(COURSES.length);
    expect(filterCourses('   ')).toHaveLength(COURSES.length);
  });
  it('matches the title, ignoring case', () => {
    expect(filterCourses('jAvA').map((c) => c.id)).toContain('java');
  });
  it('needs every word to match', () => {
    expect(filterCourses('scratch arduino')).toHaveLength(0);
    expect(filterCourses('arduino wokwi').map((c) => c.id)).toEqual(['arduino']);
  });
});

describe('Landing', () => {
  it('has one main heading and sends people to sign in', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Learn to code');
    for (const link of screen.getAllByRole('link', { name: /sign in|class code/i })) expect(link).toHaveAttribute('href', '/login');
  });

  it('lists every course, then narrows as you type', async () => {
    renderPage();
    const list = () => document.getElementById('course-list')!;
    expect(within(list()).getAllByRole('article')).toHaveLength(COURSES.length);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search courses' }), 'scratch');
    const cards = within(list()).getAllByRole('article');
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent('Scratch');
  });

  it('explains an empty search and lets you clear it', async () => {
    renderPage();
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByRole('status')).toHaveTextContent('No course matches "zzz"');
    await userEvent.click(screen.getByRole('button', { name: 'Show all courses' }));
    expect(screen.getAllByRole('article')).toHaveLength(COURSES.length);
  });

  it('switches between light and dark mode', async () => {
    renderPage();
    const before = document.documentElement.dataset.theme;
    await userEvent.click(screen.getByRole('button', { name: /light or dark/i }));
    expect(document.documentElement.dataset.theme).not.toBe(before);
  });

  it('removes its full-width styling from the page when it leaves', () => {
    const { unmount } = renderPage();
    expect(document.body).toHaveClass('landing-on');
    unmount();
    expect(document.body).not.toHaveClass('landing-on');
  });
});
