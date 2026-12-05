import { ALL_TABS, type CodeFiles, type Tab } from './workspace';

export const FALLBACK_HTML = '<p>Your tutor has not added a page to style yet.</p>';

// Sends console output and errors from the sandboxed preview up to the page.
const HOOK = '["log","error","warn"].forEach(function(k){console[k]=function(){parent.postMessage({k:k,m:[].slice.call(arguments).join(" ")},"*")}});window.onerror=function(m){parent.postMessage({k:"error",m:String(m)},"*")};';

// Stops learner code from closing our own <style> or <script> tag early.
const safe = (s: string) => s.replace(/<\/(script|style)/gi, '<\\/$1');

export function buildPreviewDoc(html: string, css: string, js: string): string {
  return `<style>${safe(css)}</style>${html}<script>${HOOK}</script><script>${safe(js)}</script>`;
}

/** When HTML is not editable in a class, the tutor's page is shown instead. */
export function previewFor(files: CodeFiles, tabs: Tab[] = ALL_TABS, fixedHtml?: string | null): string {
  const html = tabs.includes('html') ? (files.html ?? '') : fixedHtml || FALLBACK_HTML;
  return buildPreviewDoc(html, files.css ?? '', files.js ?? '');
}
