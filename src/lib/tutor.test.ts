import { ALLOWED_EXTENSIONS, KIND_LABEL, MAX_FILE_BYTES, PRESETS, SUBMISSION_EXTENSIONS, buildQuestions, checkSubmissionFile, checkUpload, parseGrade, parseMinutes, presetOf, storagePath, submissionPath } from './tutor';

describe('presetOf', () => {
  it('recognises every preset', () => {
    for (const [k, tabs] of Object.entries(PRESETS)) expect(presetOf([...tabs].reverse())).toBe(k);
  });
  it('falls back to the full set for anything odd', () => expect(presetOf([])).toBe('web'));
});

describe('checkUpload', () => {
  it.each(ALLOWED_EXTENSIONS)('accepts .%s', (ext) => expect(checkUpload({ name: `notes.${ext}`, size: 1000 })).toBeNull());
  it('is not fooled by capital letters', () => expect(checkUpload({ name: 'NOTES.PDF', size: 1000 })).toBeNull());
  it('rejects programs and scripts', () => {
    expect(checkUpload({ name: 'run.exe', size: 10 })).toMatch(/not allowed/);
    expect(checkUpload({ name: 'page.html', size: 10 })).toMatch(/not allowed/);
    expect(checkUpload({ name: 'noextension', size: 10 })).toMatch(/not allowed/);
  });
  it('rejects files over 10 MB but allows exactly 10 MB', () => {
    expect(checkUpload({ name: 'a.pdf', size: MAX_FILE_BYTES + 1 })).toMatch(/10 MB/);
    expect(checkUpload({ name: 'a.pdf', size: MAX_FILE_BYTES })).toBeNull();
  });
});

describe('storagePath', () => {
  it('puts the file under the class id and cleans the name', () => {
    expect(storagePath('c1', 'week 1 notes (final).pdf', 'abc')).toBe('c1/abc-week_1_notes__final_.pdf');
  });
  it('cannot be tricked into another folder', () => expect(storagePath('c1', '../c2/x.pdf', 'abc').split('/')).toHaveLength(2));
});

describe('parseGrade', () => {
  it.each([['0', 0], ['88', 88], [' 100 ', 100]])('accepts %s', (t, n) => expect(parseGrade(t)).toBe(n));
  it.each(['', 'abc', '101', '-5', '8.5', '1000'])('rejects "%s"', (t) => expect(parseGrade(t)).toBeNull());
});

describe('buildQuestions', () => {
  it('builds a question and keeps the right answer in place', () => {
    expect(buildQuestions([{ prompt: ' 1+1? ', options: ['1', '2', '', ''], correct: 1 }])).toEqual({ questions: [{ prompt: '1+1?', options: ['1', '2'], correct: 1 }] });
  });
  it('moves the right answer when blank options come before it', () => {
    expect(buildQuestions([{ prompt: 'Q', options: ['', 'a', '', 'b'], correct: 3 }])).toEqual({ questions: [{ prompt: 'Q', options: ['a', 'b'], correct: 1 }] });
  });
  it('rejects an empty quiz', () => expect(buildQuestions([])).toEqual({ error: 'Add at least one question.' }));
  it('rejects a question without text or with fewer than two options', () => {
    expect(buildQuestions([{ prompt: '', options: ['a', 'b'], correct: 0 }])).toHaveProperty('error');
    expect(buildQuestions([{ prompt: 'Q', options: ['a', '', '', ''], correct: 0 }])).toHaveProperty('error');
  });
  it('rejects a right answer that is blank, and names the question', () => {
    expect(buildQuestions([{ prompt: 'Q1', options: ['a', 'b'], correct: 0 }, { prompt: 'Q2', options: ['a', 'b', ''], correct: 2 }])).toEqual({ error: 'Question 2: tick a correct answer that has text.' });
  });
});

describe('parseMinutes', () => {
  it('treats an empty box as no limit', () => { expect(parseMinutes('', 240)).toEqual({ ok: true, value: null }); expect(parseMinutes('  ', 240)).toEqual({ ok: true, value: null }); });
  it.each([['1', 1], ['30', 30], [' 45 ', 45], ['240', 240]])('accepts %s', (t, n) => expect(parseMinutes(t, 240)).toEqual({ ok: true, value: n }));
  it.each(['0', '241', '-5', 'abc', '1.5', '10 min', '99999'])('rejects "%s"', (t) => expect(parseMinutes(t, 240)).toEqual({ ok: false }));
  it('uses the limit it is given', () => { expect(parseMinutes('300', 600)).toEqual({ ok: true, value: 300 }); expect(parseMinutes('601', 600)).toEqual({ ok: false }); });
});

describe('hand-in files (Scratch, Arduino, Java)', () => {
  it.each(['game.sb3', 'sketch.ino', 'Main.java', 'project.zip', 'report.pdf', 'photo.JPG'])('accepts %s', (name) => expect(checkSubmissionFile({ name, size: 1000 })).toBeNull());
  it.each(['page.html', 'run.exe', 'script.js', 'noextension', 'archive.rar'])('rejects %s', (name) => expect(checkSubmissionFile({ name, size: 1000 })).toMatch(/not allowed/));
  it('rejects files over 10 MB', () => expect(checkSubmissionFile({ name: 'a.sb3', size: MAX_FILE_BYTES + 1 })).toMatch(/10 MB/));
  it('matches the extensions the database allows', () => expect(SUBMISSION_EXTENSIONS).toEqual(expect.arrayContaining(['sb3', 'sb2', 'ino', 'java'])));
  it('builds the folder path the database checks', () => expect(submissionPath('c1', 'a1', 's1', 'my game (v2).sb3', 'u1')).toBe('c1/a1/s1/u1-my_game__v2_.sb3'));
  it('cannot escape the learner folder', () => expect(submissionPath('c1', 'a1', 's1', '../s2/x.sb3', 'u1').split('/')).toHaveLength(4));
});

describe('assignment kinds', () => {
  it('has a label for each kind', () => expect(Object.keys(KIND_LABEL)).toEqual(['project', 'file', 'link']));
});
