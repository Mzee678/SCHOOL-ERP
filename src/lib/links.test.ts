import { isHttpsUrl, linkify } from './links';

describe('linkify', () => {
  it('leaves plain text alone', () => expect(linkify('No links here')).toEqual([{ type: 'text', value: 'No links here' }]));
  it('finds a link in the middle of text', () => {
    expect(linkify('Open https://www.tinkercad.com/circuits now')).toEqual([
      { type: 'text', value: 'Open ' }, { type: 'link', value: 'https://www.tinkercad.com/circuits' }, { type: 'text', value: ' now' }]);
  });
  it('keeps the full stop out of the link', () => {
    expect(linkify('See https://scratch.mit.edu.')).toEqual([{ type: 'text', value: 'See ' }, { type: 'link', value: 'https://scratch.mit.edu' }, { type: 'text', value: '.' }]);
  });
  it('finds several links', () => expect(linkify('a https://one.com b http://two.com').filter((p) => p.type === 'link')).toHaveLength(2));
  it('never turns javascript: or data: into a link', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x']) expect(linkify(bad).every((p) => p.type === 'text')).toBe(true);
  });
  it('does not treat HTML in the text as anything but text', () => expect(linkify('<img src=x onerror=alert(1)>').every((p) => p.type === 'text')).toBe(true));
  it('rebuilds the original text exactly', () => {
    const t = 'Read https://a.com/x?y=1, then http://b.org! Done.';
    expect(linkify(t).map((p) => p.value).join('')).toBe(t);
  });
});

describe('isHttpsUrl', () => {
  it('accepts https addresses', () => expect(isHttpsUrl(' https://www.tinkercad.com/things/abc ')).toBe(true));
  it.each(['http://example.com', 'javascript:alert(1)', 'ftp://x.com', 'not a url', '', 'data:text/html,hi'])('rejects %s', (u) => expect(isHttpsUrl(u)).toBe(false));
});
