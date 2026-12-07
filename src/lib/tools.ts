export type ToolKey = 'builtin' | 'java' | 'python' | 'cpp' | 'anylang' | 'scratch' | 'turbowarp' | 'wokwi' | 'tinkercad';
export type ToolMode = 'builtin' | 'embed' | 'tab';

export interface Tool {
  key: ToolKey;
  name: string;
  blurb: string;
  mode: ToolMode;
  /** Where the tool lives. Only addresses written here are ever put in a frame. */
  url?: string;
  /** What the learner does at the end to hand the work in. */
  handIn: string;
}

const SHARE = 'Use the Share option on the site to get a link, then hand in the link. Or save your code as a file and hand the file in.';

export const TOOLS: Tool[] = [
  { key: 'builtin', name: 'Web space', blurb: 'HTML, CSS and JavaScript with a live preview', mode: 'builtin', handIn: 'Save your project here, then hand it in from the assignment page.' },
  { key: 'java', name: 'Java', blurb: 'Write and run Java in your browser', mode: 'embed', url: 'https://onecompiler.com/embed/java', handIn: SHARE },
  { key: 'python', name: 'Python', blurb: 'Write and run Python in your browser', mode: 'embed', url: 'https://onecompiler.com/embed/python', handIn: SHARE },
  { key: 'cpp', name: 'C++', blurb: 'Write and run C++ in your browser', mode: 'embed', url: 'https://onecompiler.com/embed/cpp', handIn: SHARE },
  { key: 'anylang', name: 'Any language', blurb: 'Pick from many programming languages', mode: 'embed', url: 'https://onecompiler.com/embed/', handIn: SHARE },
  { key: 'scratch', name: 'Scratch', blurb: 'Build with blocks. Opens in its own tab', mode: 'tab', url: 'https://scratch.mit.edu/projects/editor/', handIn: 'When you finish, save the project to your computer as an .sb3 file and hand the file in. Or share the project and hand in its link.' },
  { key: 'turbowarp', name: 'TurboWarp', blurb: 'A fast Scratch editor. Opens in its own tab', mode: 'tab', url: 'https://turbowarp.org/editor', handIn: 'Save the project to your computer as an .sb3 file and hand the file in.' },
  { key: 'wokwi', name: 'Arduino simulator (Wokwi)', blurb: 'Wire and program a virtual Arduino. Opens in its own tab', mode: 'tab', url: 'https://wokwi.com/projects/new/arduino-uno', handIn: 'Use the Share option to get a link and hand the link in. Or save your sketch as an .ino file and hand the file in.' },
  { key: 'tinkercad', name: 'Tinkercad Circuits', blurb: 'Build and test circuits. Opens in its own tab', mode: 'tab', url: 'https://www.tinkercad.com/circuits', handIn: 'Share your circuit, copy its link, and hand the link in.' },
];

export const DEFAULT_TOOLS: ToolKey[] = ['builtin'];
export const toolByKey = (key: string): Tool | undefined => TOOLS.find((t) => t.key === key);

/** Turns the keys saved on a class into tools, in catalogue order. Unknown keys are ignored. */
export function toolsFor(keys: readonly string[] | null | undefined): Tool[] {
  const wanted = new Set(keys && keys.length ? keys : DEFAULT_TOOLS);
  return TOOLS.filter((t) => wanted.has(t.key));
}

/**
 * A handed-in link that can be shown inside the page, or null. Only a few known sites are allowed,
 * and the address must match exactly, so a look-alike such as scratch.mit.edu.evil.com is never framed.
 */
export function embedUrlFor(link: string): string | null {
  const s = link.trim();
  const scratch = s.match(/^https:\/\/scratch\.mit\.edu\/projects\/(\d+)\/?(?:[?#].*)?$/);
  if (scratch) return `https://scratch.mit.edu/projects/${scratch[1]}/embed`;
  const turbo = s.match(/^https:\/\/turbowarp\.org\/(\d+)\/?(?:[?#].*)?$/);
  if (turbo) return `https://turbowarp.org/${turbo[1]}/embed`;
  const one = s.match(/^https:\/\/onecompiler\.com\/([a-z0-9+#-]+)\/([a-z0-9]+)\/?(?:[?#].*)?$/i);
  if (one && one[1].toLowerCase() !== 'embed') return `https://onecompiler.com/embed/${one[1]}/${one[2]}`;
  return null;
}

/** The sandbox for third-party frames. They run on their own web address, so they cannot reach this site. */
export const FRAME_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads';
