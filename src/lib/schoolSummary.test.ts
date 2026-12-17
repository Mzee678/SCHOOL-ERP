import { attentionFor, matchPerson, memberProfile, type Person } from './schoolSummary';

const person = (id: string, name: string, username = name.toLowerCase()): Person => ({ id, display_name: name, username, role: 'tutor', is_active: true, grade: null });

describe('matchPerson', () => {
  it('matches name or username, ignoring case', () => {
    expect(matchPerson('AMINA', person('1', 'Amina Noor', 'amina.noor08'))).toBe(true);
    expect(matchPerson('noor08', person('1', 'Amina Noor', 'amina.noor08'))).toBe(true);
  });
  it('needs every word to match', () => {
    expect(matchPerson('amina brian', person('1', 'Amina Noor'))).toBe(false);
    expect(matchPerson('amina noor', person('1', 'Amina Noor'))).toBe(true);
  });
  it('matches everyone when the search is empty', () => {
    expect(matchPerson('  ', person('1', 'Amina Noor'))).toBe(true);
  });
});

describe('memberProfile', () => {
  const byId = new Map([['u1', person('u1', 'Jane')], ['u2', person('u2', 'Peter')]]);
  it('uses the usual column names first', () => {
    expect(memberProfile({ school_id: 's1', user_id: 'u2', member_role: 'tutor' }, byId)?.display_name).toBe('Peter');
  });
  it('finds the account in any other column when the name is unusual', () => {
    expect(memberProfile({ id: 'm9', school_id: 's1', teacher: 'u1', member_role: 'tutor' }, byId)?.display_name).toBe('Jane');
  });
  it('never mistakes the school id for a person', () => {
    expect(memberProfile({ school_id: 'u1', member_role: 'tutor' }, byId)).toBeNull();
  });
  it('returns null when nobody matches', () => {
    expect(memberProfile({ school_id: 's1', user_id: 'zzz' }, byId)).toBeNull();
  });
});

describe('attentionFor', () => {
  it('is empty for a school that is set up', () => {
    expect(attentionFor({ admins: 1, tutors: 2, learners: 30, classes: 3, emptyClasses: 0 })).toEqual([]);
  });
  it('flags a new school in order', () => {
    expect(attentionFor({ admins: 0, tutors: 0, learners: 0, classes: 0, emptyClasses: 0 })).toEqual([
      expect.stringMatching(/No school administrator/), expect.stringMatching(/No tutors/), 'No classes yet.', 'No learners yet.',
    ]);
  });
  it('counts classes with no learners, in the singular and plural', () => {
    expect(attentionFor({ admins: 1, tutors: 1, learners: 5, classes: 3, emptyClasses: 1 })).toEqual(['1 class has no learners yet.']);
    expect(attentionFor({ admins: 1, tutors: 1, learners: 5, classes: 3, emptyClasses: 2 })).toEqual(['2 classes have no learners yet.']);
  });
});
