import type { Tab } from './workspace';

/* ---- coding space presets ---- */
export type PresetKey = 'web' | 'htmlcss' | 'html' | 'css' | 'js';
export const PRESETS: Record<PresetKey, Tab[]> = { web: ['html', 'css', 'js'], htmlcss: ['html', 'css'], html: ['html'], css: ['css'], js: ['js'] };
export const PRESET_LABEL: Record<PresetKey, string> = {
  web: 'HTML, CSS and JavaScript', htmlcss: 'HTML and CSS', html: 'HTML only', css: 'CSS only (they style a page you provide)', js: 'JavaScript only',
};
export function presetOf(tabs: Tab[]): PresetKey {
  const found = (Object.keys(PRESETS) as PresetKey[]).find((k) => PRESETS[k].length === tabs.length && PRESETS[k].every((t) => tabs.includes(t)));
  return found ?? 'web';
}

/* ---- note file uploads ---- */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'txt'];

export function checkUpload(file: { name: string; size: number }): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) return 'That file type is not allowed. Use PDF, Word, PowerPoint, an image or a text file.';
  if (file.size > MAX_FILE_BYTES) return 'That file is over 10 MB.';
  return null;
}

/** Files are stored under the class id, because the folder name decides who may read them. */
export const storagePath = (classId: string, fileName: string, uniqueId: string): string =>
  `${classId}/${uniqueId}-${fileName.replace(/[^A-Za-z0-9._-]/g, '_')}`;

/* ---- grading ---- */
export function parseGrade(text: string): number | null {
  if (!/^\d{1,3}$/.test(text.trim())) return null;
  const n = Number(text);
  return n >= 0 && n <= 100 ? n : null;
}

/* ---- quiz builder ---- */
export interface QuestionDraft { prompt: string; options: string[]; correct: number }
export interface QuizQuestion { prompt: string; options: string[]; correct: number }

/** Blank options are dropped, and the right answer follows its option to its new position. */
export function buildQuestions(drafts: QuestionDraft[]): { questions: QuizQuestion[] } | { error: string } {
  if (drafts.length === 0) return { error: 'Add at least one question.' };
  const questions: QuizQuestion[] = [];
  for (const [i, d] of drafts.entries()) {
    const prompt = d.prompt.trim();
    const kept = d.options.map((text, index) => ({ text: text.trim(), index })).filter((o) => o.text);
    if (!prompt || kept.length < 2) return { error: `Question ${i + 1} needs a question and at least two options.` };
    const correct = kept.findIndex((o) => o.index === d.correct);
    if (correct < 0) return { error: `Question ${i + 1}: tick a correct answer that has text.` };
    questions.push({ prompt, options: kept.map((o) => o.text), correct });
  }
  return { questions };
}

/* ---- assignment kinds, timers and hand-in files ---- */
export type AssignmentKind = 'project' | 'file' | 'link';
export const KIND_LABEL: Record<AssignmentKind, string> = { project: 'Coding space project', file: 'File upload', link: 'Link' };

/** An empty box means no time limit. Anything else must be a whole number of minutes from 1 to `max`. */
export function parseMinutes(text: string, max: number): { ok: true; value: number | null } | { ok: false } {
  const t = text.trim();
  if (t === '') return { ok: true, value: null };
  if (!/^\d{1,4}$/.test(t)) return { ok: false };
  const n = Number(t);
  return n >= 1 && n <= max ? { ok: true, value: n } : { ok: false };
}

export const SUBMISSION_EXTENSIONS = ['sb3', 'sb2', 'ino', 'java', 'zip', 'pdf', 'png', 'jpg', 'jpeg', 'txt', 'doc', 'docx', 'ppt', 'pptx'];

export function checkSubmissionFile(file: { name: string; size: number }): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!SUBMISSION_EXTENSIONS.includes(ext)) return 'That file type is not allowed. Use Scratch (.sb3), Arduino (.ino), Java (.java), a zip, PDF, image, text or Office file.';
  if (file.size > MAX_FILE_BYTES) return 'That file is over 10 MB.';
  return null;
}

/** <class>/<assignment>/<learner>/<file>: the folders are how the database knows whose file it is. */
export const submissionPath = (classId: string, assignmentId: string, studentId: string, fileName: string, uniqueId: string): string =>
  `${classId}/${assignmentId}/${studentId}/${uniqueId}-${fileName.replace(/[^A-Za-z0-9._-]/g, '_')}`;
