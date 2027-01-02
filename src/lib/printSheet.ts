import type { CreatedAccount } from './accounts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function printSheet(rows: CreatedAccount[], school: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<style>body{font-family:sans-serif;color:#222}div{border:1px dashed #555;padding:12px;margin:8px 0;break-inside:avoid}</style>${rows.map((r) => `<div><b>${esc(r.name)}</b><br>${esc(school)}<br>Username: <code>${esc(r.username ?? '')}</code><br>Password: <code>${esc(r.password ?? '')}</code></div>`).join('')}`);
  w.document.close();
  w.print();
}

