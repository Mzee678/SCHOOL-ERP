import { navFor } from './nav';

describe('navFor', () => {
  it('gives learners Home, My courses, Coding space and Join a class', () => expect(navFor('learner').map((i) => i.label)).toEqual(['Home', 'My courses', 'Coding space', 'Join a class']));
  it('gives tutors My classes and Courses, and no timetable', () => expect(navFor('tutor').map((i) => i.label)).toEqual(['My classes', 'Courses']));
  it('gives a school Overview, Accounts, Classes and Reports', () => expect(navFor('school').map((i) => i.label)).toEqual(['Overview', 'Accounts', 'Classes', 'Reports']));
  it('gives the admin Schools and the Timetable as well', () => expect(navFor('admin').map((i) => i.label)).toEqual(['Overview', 'Schools', 'Timetable', 'Accounts', 'Classes', 'Reports']));
  it('gives parents Home', () => expect(navFor('family').map((i) => i.label)).toEqual(['Home']));
});
