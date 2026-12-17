import { LESSON_TEMPLATES, classCourseMark, guessLanguage, nextLessonTitle, nextPosition, templateBody } from './lessonTemplates';

describe('lesson templates', () => {
  it('offers a blank lesson and several ready-made ones', () => {
    expect(LESSON_TEMPLATES[0]).toMatchObject({ id: 'blank', body: '' });
    expect(LESSON_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    expect(new Set(LESSON_TEMPLATES.map((t) => t.id)).size).toBe(LESSON_TEMPLATES.length);
  });
  it('gives every ready-made template real content and a hint', () => {
    for (const t of LESSON_TEMPLATES.filter((x) => x.id !== 'blank')) {
      expect(t.body.length).toBeGreaterThan(60);
      expect(t.hint).not.toBe('');
    }
  });
  it('finds the text of a template by id', () => {
    expect(templateBody('concept')).toContain('KEY IDEAS');
    expect(templateBody('project')).toContain('PROJECT BRIEF');
  });
});

describe('nextLessonTitle', () => {
  it('starts at Lesson 1', () => expect(nextLessonTitle([])).toBe('Lesson 1'));
  it('counts on from the last numbered lesson', () => {
    expect(nextLessonTitle([{ title: 'Lesson 1' }, { title: 'Lesson 2' }])).toBe('Lesson 3');
  });
  it('never repeats a number after a lesson was deleted', () => {
    expect(nextLessonTitle([{ title: 'Lesson 1' }, { title: 'Lesson 3' }])).toBe('Lesson 4');
  });
  it('copes with titles that have more words, and with unnumbered ones', () => {
    expect(nextLessonTitle([{ title: 'lesson 4: Loops' }])).toBe('Lesson 5');
    expect(nextLessonTitle([{ title: 'Welcome' }, { title: 'Setup' }])).toBe('Lesson 3');
  });
});

describe('nextPosition', () => {
  it('goes after the highest position', () => {
    expect(nextPosition([])).toBe(1);
    expect(nextPosition([{ position: 1 }, { position: 5 }, { position: 2 }])).toBe(6);
  });
});

describe('guessLanguage', () => {
  it.each([['Scratch Grade 7', 'scratch'], ['PYTHON club', 'python'], ['Java Grade 9', 'java'], ['JavaScript basics', 'javascript'], ['Arduino lab', 'arduino'], ['CSS', 'css'], ['Introduction to HTML & CSS', 'css'], ['Grade 4', 'html']])('%s -> %s', (name, lang) => {
    expect(guessLanguage(name)).toBe(lang);
  });
});

describe('classCourseMark', () => {
  it('is different for every class', () => expect(classCourseMark('a')).not.toBe(classCourseMark('b')));
});
