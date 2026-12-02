import { validateNewPassword } from './passwords';

describe('validateNewPassword', () => {
  it('accepts a good password', () => expect(validateNewPassword('river-stone-42', 'river-stone-42', 'amina')).toBeNull());
  it('rejects short passwords', () => expect(validateNewPassword('short', 'short', 'amina')).toMatch(/8/));
  it('rejects mismatches', () => expect(validateNewPassword('river-stone-42', 'river-stone-43', 'amina')).toMatch(/match/));
  it('rejects the default admin password in any case', () => expect(validateNewPassword('Admin123', 'Admin123', 'admin')).toMatch(/different/));
  it('rejects using the username as the password', () => expect(validateNewPassword('amina.noor42', 'amina.noor42', 'Amina.Noor42')).toMatch(/different/));
});
