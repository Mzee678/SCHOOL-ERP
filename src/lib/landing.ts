/** What the public landing page says about each course. Kept as plain data so it can be tested and edited without touching the page. */

export type CourseKind = 'web' | 'programming' | 'visual' | 'hardware';

export interface LandingCourse {
  id: string;
  title: string;
  kind: CourseKind;
  kindLabel: string;
  blurb: string;
  /** Where learners write or build their work. */
  codesIn: string;
  /** What they hand in. */
  handIn: string;
  /** A line of real code shown on the card. */
  snippet: string;
}

export const COURSES: LandingCourse[] = [
  { id: 'html', title: 'HTML', kind: 'web', kindLabel: 'Web', blurb: 'Build your first web pages: headings, images, links and forms.', codesIn: 'Browser editor', handIn: 'Your page', snippet: '<h1>Hello, Africa</h1>' },
  { id: 'css', title: 'CSS', kind: 'web', kindLabel: 'Web', blurb: 'Make pages look good with colour, layout and simple animation.', codesIn: 'Browser editor', handIn: 'Your page', snippet: 'h1 { color: orange; }' },
  { id: 'javascript', title: 'JavaScript', kind: 'web', kindLabel: 'Web', blurb: 'Make pages respond to clicks, input and data.', codesIn: 'Browser editor', handIn: 'Your page', snippet: 'console.log("Hello");' },
  { id: 'java', title: 'Java', kind: 'programming', kindLabel: 'Programming', blurb: 'Learn how programs think: variables, loops, methods and classes.', codesIn: 'Embedded editor', handIn: 'A .java file or link', snippet: 'System.out.println("Hi");' },
  { id: 'python', title: 'Python', kind: 'programming', kindLabel: 'Programming', blurb: 'A clear first language for problem solving and small tools.', codesIn: 'Embedded editor', handIn: 'A file or link', snippet: 'print("Hello")' },
  { id: 'scratch', title: 'Scratch', kind: 'visual', kindLabel: 'Visual', blurb: 'Snap blocks together to make stories, games and animations.', codesIn: 'Scratch, in its own tab', handIn: 'A .sb3 file or share link', snippet: 'when flag clicked' },
  { id: 'arduino', title: 'Arduino', kind: 'hardware', kindLabel: 'Hardware', blurb: 'Program circuits: blink lights, read sensors, move motors.', codesIn: 'Wokwi or Tinkercad, in their own tab', handIn: 'An .ino file or link', snippet: 'digitalWrite(LED, HIGH);' },
];

/** Case-insensitive match on title, kind, description and tools. An empty search shows everything. */
export function filterCourses(query: string, courses: LandingCourse[] = COURSES): LandingCourse[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return courses;
  return courses.filter((c) => {
    const haystack = `${c.title} ${c.kindLabel} ${c.blurb} ${c.codesIn} ${c.handIn}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}
