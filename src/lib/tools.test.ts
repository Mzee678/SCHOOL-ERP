import { DEFAULT_TOOLS, FRAME_SANDBOX, TOOLS, embedUrlFor, toolByKey, toolsFor } from './tools';

describe('the catalogue', () => {
  it('has the coding spaces the pilot needs: web, Java, Scratch and Arduino', () => {
    const keys = TOOLS.map((t) => t.key);
    expect(keys).toEqual(expect.arrayContaining(['builtin', 'java', 'scratch', 'wokwi', 'tinkercad', 'python', 'anylang']));
  });
  it('only frames https addresses on the sites we chose', () => {
    for (const t of TOOLS.filter((x) => x.mode === 'embed')) {
      expect(t.url).toMatch(/^https:\/\/onecompiler\.com\/embed\//);
    }
  });
  it('gives every tool that opens in a tab or frame an https address', () => {
    for (const t of TOOLS.filter((x) => x.mode !== 'builtin')) expect(t.url).toMatch(/^https:\/\//);
  });
  it('tells learners how to hand in from every tool', () => {
    for (const t of TOOLS) expect(t.handIn.length).toBeGreaterThan(20);
  });
  it('sends Scratch and Arduino to their own tab, because Scratch refuses to be framed', () => {
    for (const k of ['scratch', 'turbowarp', 'wokwi', 'tinkercad']) expect(toolByKey(k)?.mode).toBe('tab');
  });
  it('has unique keys that match the database list', () => {
    const keys = TOOLS.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.sort()).toEqual(['anylang', 'builtin', 'cpp', 'java', 'python', 'scratch', 'tinkercad', 'turbowarp', 'wokwi']);
  });
});

describe('toolsFor', () => {
  it('defaults to the built-in web space', () => {
    expect(toolsFor(undefined).map((t) => t.key)).toEqual(DEFAULT_TOOLS);
    expect(toolsFor([]).map((t) => t.key)).toEqual(['builtin']);
    expect(toolsFor(null).map((t) => t.key)).toEqual(['builtin']);
  });
  it('keeps catalogue order and ignores keys it does not know', () => {
    expect(toolsFor(['wokwi', 'hackertool', 'java', 'builtin']).map((t) => t.key)).toEqual(['builtin', 'java', 'wokwi']);
  });
});

describe('embedUrlFor (previewing handed-in links)', () => {
  it.each([
    ['https://scratch.mit.edu/projects/414716080/', 'https://scratch.mit.edu/projects/414716080/embed'],
    ['https://scratch.mit.edu/projects/414716080', 'https://scratch.mit.edu/projects/414716080/embed'],
    ['https://scratch.mit.edu/projects/414716080/?x=1', 'https://scratch.mit.edu/projects/414716080/embed'],
    ['https://turbowarp.org/15832807', 'https://turbowarp.org/15832807/embed'],
    ['https://onecompiler.com/java/3wyne344h', 'https://onecompiler.com/embed/java/3wyne344h'],
    ['  https://scratch.mit.edu/projects/1/  ', 'https://scratch.mit.edu/projects/1/embed'],
  ])('%s becomes %s', (link, embed) => expect(embedUrlFor(link)).toBe(embed));

  it.each([
    'https://scratch.mit.edu.evil.com/projects/123',
    'https://evil.com/scratch.mit.edu/projects/123',
    'https://scratch.mit.edu@evil.com/projects/123',
    'http://scratch.mit.edu/projects/123',
    'javascript:alert(1)',
    'https://scratch.mit.edu/projects/abc',
    'https://scratch.mit.edu/users/someone',
    'https://wokwi.com/projects/123',
    'https://www.tinkercad.com/things/abc',
    'https://onecompiler.com/embed/3wyne344h',
    'https://turbowarp.org/editor',
    '',
  ])('never frames "%s"', (link) => expect(embedUrlFor(link)).toBeNull());
});

describe('FRAME_SANDBOX', () => {
  it('lets third-party tools work but never allows top-level navigation or the parent page', () => {
    expect(FRAME_SANDBOX).toContain('allow-scripts');
    expect(FRAME_SANDBOX).not.toContain('allow-top-navigation');
    expect(FRAME_SANDBOX).not.toContain('allow-top-navigation-by-user-activation');
  });
});
