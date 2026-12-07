import { useState } from 'react';
import Status from '../../components/Status';
import { PRESETS, PRESET_LABEL, presetOf, type PresetKey } from '../../lib/tutor';
import { TOOLS, toolsFor, type ToolKey } from '../../lib/tools';
import { supabase } from '../../lib/supabase';
import type { ManagedClass, Msg } from './types';

export default function ClassSettings({ cls, onSaved }: { cls: ManagedClass; onSaved: () => void }) {
  const [name, setName] = useState(cls.name);
  const [preset, setPreset] = useState<PresetKey>(presetOf(cls.workspace_tabs));
  const [html, setHtml] = useState(cls.workspace_html);
  const [note, setNote] = useState(cls.announcement);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [tools, setTools] = useState<ToolKey[]>(() => toolsFor(cls.tools).map((t) => t.key));
  const tabs = PRESETS[preset];
  const hasWeb = tools.includes('builtin');
  const toggleTool = (key: ToolKey) => setTools((cur) => (cur.includes(key) ? (cur.length > 1 ? cur.filter((k) => k !== key) : cur) : TOOLS.map((t) => t.key).filter((k) => k === key || cur.includes(k))));

  const save = async () => {
    const { error } = await supabase.from('classes').update({
      name: name.trim() || cls.name, workspace_tabs: tabs, workspace_html: tabs.includes('html') ? '' : html, announcement: note, tools,
    }).eq('id', cls.id);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: 'Settings saved. Learners see the change next time they open the class.' });
    onSaved();
  };

  return (
    <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Class settings</h2>
      <label htmlFor="cs-name" className="mb-1 block text-xs text-mute">Class name</label>
      <input id="cs-name" className="field mb-3" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <fieldset className="mb-3 rounded-2xl p-3 shadow-inset">
        <legend className="px-1 text-xs text-mute">Coding spaces for this class</legend>
        {TOOLS.map((t) => (
          <label key={t.key} className="flex cursor-pointer items-start gap-2.5 py-1.5">
            <input type="checkbox" className="mt-1" checked={tools.includes(t.key)} onChange={() => toggleTool(t.key)} />
            <span><b className="text-[13px]">{t.name}</b><small className="block text-xs text-mute">{t.blurb}</small></span>
          </label>
        ))}
        <div className="mt-1 text-[11px] text-mute">Tools marked "opens in its own tab" cannot run inside another website. Learners hand in a file or a link from them.</div>
      </fieldset>
      {hasWeb && (<>
      <label htmlFor="cs-preset" className="mb-1 block text-xs text-mute">What learners can write in the Web space</label>
      <select id="cs-preset" className="field mb-3" value={preset} onChange={(e) => setPreset(e.target.value as PresetKey)}>
        {(Object.keys(PRESETS) as PresetKey[]).map((k) => <option key={k} value={k}>{PRESET_LABEL[k]}</option>)}
      </select>
      </>)}
      {hasWeb && !tabs.includes('html') && (<>
        <label htmlFor="cs-html" className="mb-1 block text-xs text-mute">Page for learners to work on (HTML)</label>
        <textarea id="cs-html" spellCheck={false} className="mb-3 h-[120px] w-full rounded-2xl border border-line bg-[#1d1d24] p-3 font-mono text-[13px] text-[#e8e8f2]" value={html} maxLength={20000} onChange={(e) => setHtml(e.target.value)} />
      </>)}
      <label htmlFor="cs-note" className="mb-1 block text-xs text-mute">Announcement for the class</label>
      <textarea id="cs-note" className="field mb-3 h-20" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
      <button type="button" className="btn btn-primary" onClick={() => void save()}>Save settings</button>
      <Status msg={msg} />
    </section>
  );
}
