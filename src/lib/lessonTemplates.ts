/** Ready-made lesson layouts for tutors. A template is only a starting text: the tutor can change every word. */

export type TemplateId = 'blank' | 'concept' | 'hands-on' | 'revision' | 'project';

export interface LessonTemplate { id: TemplateId; label: string; hint: string; body: string }

export const LESSON_TEMPLATES: LessonTemplate[] = [
  { id: 'blank', label: 'Blank lesson', hint: 'Start with an empty page.', body: '' },
  {
    id: 'concept', label: 'Concept lesson', hint: 'Teach one new idea with an example.',
    body: `WHAT WE WILL LEARN
- 

KEY IDEAS
1. 
2. 

EXAMPLE
(Show a small example here.)

TRY IT YOURSELF
(Give one small task.)

CHECK YOURSELF
- I can explain: 
- I can do: 
`,
  },
  {
    id: 'hands-on', label: 'Hands-on coding', hint: 'Learners follow steps and write code.',
    body: `GOAL
By the end of this lesson I can: 

WARM-UP (5 minutes)
- 

STEP BY STEP
Step 1: 
Step 2: 
Step 3: 

CHALLENGE
(A harder task for learners who finish early.)

SHARE
Show your work to a friend or to your tutor.
`,
  },
  {
    id: 'revision', label: 'Revision', hint: 'Recap, practise and check understanding.',
    body: `RECAP
- 

PRACTICE
1. 
2. 
3. 

COMMON MISTAKES
- 

EXIT QUESTION
(One question to answer before leaving.)
`,
  },
  {
    id: 'project', label: 'Project lesson', hint: 'Plan, build, test and show a project.',
    body: `PROJECT BRIEF
What we are making: 

PLAN
- What will it do?
- What do I need?

BUILD
Step 1: 
Step 2: 

TEST
- Does it work? What can I fix?

SHOW AND TELL
(Who will see it? What will I say?)
`,
  },
];

export const templateBody = (id: TemplateId): string => LESSON_TEMPLATES.find((t) => t.id === id)?.body ?? '';

/** "Lesson 1", "Lesson 2"... continuing from the highest number already used, so deleting one never causes a repeat. */
export function nextLessonTitle(lessons: { title: string }[]): string {
  const used = lessons.map((l) => /^lesson\s+(\d+)/i.exec(l.title.trim())).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
  return `Lesson ${used.length > 0 ? Math.max(...used) + 1 : lessons.length + 1}`;
}

/** The position for a new lesson: after the last one. */
export const nextPosition = (lessons: { position: number }[]): number => lessons.reduce((m, l) => Math.max(m, l.position), 0) + 1;

/** Marks the course that belongs to one class, so it is found again even if the class is renamed. */
export const classCourseMark = (classId: string): string => `class-lessons:${classId}`;

export const LANGUAGES = [['html', 'HTML'], ['css', 'CSS'], ['javascript', 'JavaScript'], ['java', 'Java'], ['python', 'Python'], ['scratch', 'Scratch'], ['arduino', 'Arduino']] as const;

/** A sensible first guess for the language from the class name. The tutor can change it. */
export function guessLanguage(className: string): string {
  const n = className.toLowerCase();
  for (const key of ['scratch', 'python', 'arduino', 'javascript', 'java', 'css'] as const) if (n.includes(key)) return key;
  return 'html';
}
