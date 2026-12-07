import { render, screen } from '@testing-library/react';
import Countdown from './Countdown';
import Linkified from './Linkified';

describe('Countdown', () => {
  it('shows the time left in a timer element', () => {
    render(<Countdown ms={307_000} />);
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('5:07');
  });
  it('changes colour band as time runs out', () => {
    const { rerender } = render(<Countdown ms={20 * 60_000} />);
    expect(screen.getByText('20:00')).toHaveAttribute('data-urgency', 'calm');
    rerender(<Countdown ms={4 * 60_000} />);
    expect(screen.getByText('4:00')).toHaveAttribute('data-urgency', 'warning');
    rerender(<Countdown ms={30_000} />);
    expect(screen.getByText('0:30')).toHaveAttribute('data-urgency', 'urgent');
  });
  it('can carry a different label', () => {
    render(<Countdown ms={5000} label="Time for this CAT" />);
    expect(screen.getByRole('timer', { name: 'Time for this CAT' })).toBeInTheDocument();
  });
});

describe('Linkified', () => {
  it('makes web links open safely in a new tab', () => {
    render(<Linkified text="Use https://www.tinkercad.com/circuits for this one" />);
    const a = screen.getByRole('link', { name: 'https://www.tinkercad.com/circuits' });
    expect(a).toHaveAttribute('href', 'https://www.tinkercad.com/circuits');
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it('never makes a clickable javascript: link', () => {
    render(<Linkified text="click javascript:alert(1) now" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
  it('shows HTML as text, not as markup', () => {
    const { container } = render(<Linkified text="<b>bold</b>" />);
    expect(container.querySelector('b')).toBeNull();
    expect(container).toHaveTextContent('<b>bold</b>');
  });
});
