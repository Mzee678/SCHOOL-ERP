export type Tab = 'html' | 'css' | 'js';
export type CodeFiles = Partial<Record<Tab, string>>;

export const ALL_TABS: Tab[] = ['html', 'css', 'js'];
export const TAB_LABEL: Record<Tab, string> = { html: 'HTML', css: 'CSS', js: 'JavaScript' };

export const STARTER: Record<Tab, string> = {
  html: '<h1>Hello!</h1>\n<button id="b">Click me</button>',
  css: 'body{font-family:sans-serif;text-align:center;padding:30px}\nbutton{padding:10px 18px;font-size:16px}',
  js: 'document.getElementById("b").onclick=function(){\n  document.body.style.background="#ecebfa";\n  console.log("Button clicked");\n};',
};

export const starterFor = (tabs: Tab[]): CodeFiles => Object.fromEntries(tabs.map((t) => [t, STARTER[t]]));
export const blankFor = (tabs: Tab[]): CodeFiles => Object.fromEntries(tabs.map((t) => [t, '']));

/** Keeps only the allowed code types, and always returns a string for each of them. */
export function filterFiles(files: Record<string, unknown> | null | undefined, tabs: Tab[]): CodeFiles {
  return Object.fromEntries(tabs.map((t) => [t, typeof files?.[t] === 'string' ? (files[t] as string) : '']));
}
