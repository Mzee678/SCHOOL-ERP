import { render, screen, within } from '@testing-library/react';
import GrowthChart from './GrowthChart';
import { growthSeries } from '../lib/adminStats';

const now = new Date('2026-12-18T09:00:00Z');

describe('GrowthChart', () => {
  it('draws one bar for each month', () => {
    const { container } = render(<GrowthChart points={growthSeries(['2026-10-05T10:00:00Z', '2026-12-01T10:00:00Z'], now)} />);
    expect(container.querySelectorAll('rect')).toHaveLength(12);
  });

  it('describes itself to a screen reader, with the numbers in a table', () => {
    render(<GrowthChart points={growthSeries(['2026-10-05T10:00:00Z', '2026-12-01T10:00:00Z'], now)} />);
    expect(screen.getByRole('img', { name: 'Learners registered: 2 in total, 1 added this month.' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Learners registered by month' });
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(within(table).getByText('Oct 2026').closest('tr')).toHaveTextContent('1');
  });

  it('shows the total on top of each bar that has learners in it', () => {
    const { container } = render(<GrowthChart points={growthSeries(['2026-12-01T10:00:00Z'], now)} />);
    const labels = [...container.querySelectorAll('text')].map((t) => t.textContent);
    expect(labels).toContain('1');
    expect(labels).toContain('Dec');
  });

  it('copes with no learners at all, without broken sizes', () => {
    const { container } = render(<GrowthChart points={growthSeries([], now)} />);
    for (const r of container.querySelectorAll('rect')) expect(Number(r.getAttribute('height'))).toBeGreaterThanOrEqual(0);
    expect(container.innerHTML).not.toContain('NaN');
  });

  it('keeps a month with learners visible even when it is tiny next to the biggest', () => {
    const many = Array.from({ length: 500 }, () => '2026-01-10T10:00:00Z').concat(['2026-12-01T10:00:00Z']);
    const { container } = render(<GrowthChart points={growthSeries(many, now)} />);
    const heights = [...container.querySelectorAll('rect')].map((r) => Number(r.getAttribute('height')));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(2);
  });
});
