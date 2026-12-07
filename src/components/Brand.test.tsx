import { render, screen } from '@testing-library/react';
import { BRAND_NAME, BrandName, FullLogo, Logo } from './Brand';

describe('brand', () => {
  it('uses the name from the logo, spelled CodezAfrica', () => expect(BRAND_NAME).toBe('CodezAfrica'));
  it('shows the full logo once to screen readers, with a dark-mode copy that is hidden from them', () => {
    const { container } = render(<FullLogo />);
    expect(screen.getAllByAltText('CodezAfrica')).toHaveLength(1);
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    expect(imgs[0].className).toContain('dark:hidden');
    expect(imgs[1].className).toContain('hidden');
    expect(imgs[1].getAttribute('aria-hidden')).toBe('true');
    expect(imgs[0].getAttribute('src')).not.toBe(imgs[1].getAttribute('src'));
  });
  it('the small mark is decorative, next to the name in text', () => {
    const { container } = render(<Logo />);
    for (const img of container.querySelectorAll('img')) expect(img.getAttribute('alt')).toBe('');
    expect(container.querySelectorAll('img')).toHaveLength(2);
  });
  it('writes the name in text as CODEZ + AFRICA and reads it as CodezAfrica', () => {
    render(<BrandName />);
    const name = screen.getByLabelText('CodezAfrica');
    expect(name).toHaveTextContent('CODEZAFRICA');
    expect(name.querySelector('b')).toHaveTextContent('AFRICA');
  });
});
