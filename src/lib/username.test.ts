import { friendlyAuthError, isValidUsername, usernameToEmail } from './username';

describe('usernameToEmail', () => {
  it('lowercases, trims and adds the hidden domain', () => {
    expect(usernameToEmail('  Amina.Noor42 ')).toBe('amina.noor42@erp.local');
  });
});

describe('isValidUsername', () => {
  it.each(['amina', 'amina.noor42', 'a_b-c', 'abc'])('accepts %s', (u) => expect(isValidUsername(u)).toBe(true));
  it.each(['ab', '', 'has space', 'bad@name', 'x'.repeat(31), 'naïve'])('rejects %s', (u) => expect(isValidUsername(u)).toBe(false));
});

describe('friendlyAuthError', () => {
  it('explains a wrong login', () => expect(friendlyAuthError('Invalid login credentials')).toBe('Wrong username or password.'));
  it('explains rate limiting', () => expect(friendlyAuthError('email rate limit exceeded')).toMatch(/Too many tries/));
  it('passes unknown messages through', () => expect(friendlyAuthError('Something odd')).toBe('Something odd'));
});
