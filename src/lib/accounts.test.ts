import { credentialsCsv, parseLearnerLines, parseNameLines } from './accounts';

describe('parseLearnerLines', () => {
  it('reads name and grade, whatever the separator', () => {
    expect(parseLearnerLines('Amina Noor, 6\nBrian Otieno 7\n  Zawadi Kim;5  ')).toEqual({ people: [{ name: 'Amina Noor', grade: 6 }, { name: 'Brian Otieno', grade: 7 }, { name: 'Zawadi Kim', grade: 5 }] });
  });
  it('skips blank lines', () => expect(parseLearnerLines('\nAmina, 6\n\n')).toEqual({ people: [{ name: 'Amina', grade: 6 }] }));
  it.each(['Amina', 'Amina, 0', 'Amina, 14', '6'])('rejects "%s" and names the line', (line) => {
    const r = parseLearnerLines(`Good Name, 5\n${line}`);
    expect(r).toHaveProperty('error');
    expect((r as { error: string }).error).toContain(line);
  });
  it('rejects empty input', () => expect(parseLearnerLines('  \n ')).toEqual({ error: 'Type at least one name.' }));
});

describe('parseNameLines', () => {
  it('takes one name per line', () => expect(parseNameLines('Karla Mwangi\n\nPeter Ouma')).toEqual({ people: [{ name: 'Karla Mwangi' }, { name: 'Peter Ouma' }] }));
  it('rejects empty input', () => expect(parseNameLines('')).toHaveProperty('error'));
});

describe('credentialsCsv', () => {
  it('writes a header and quotes every cell', () => {
    expect(credentialsCsv([{ name: 'Amina "AJ" Noor', username: 'amina.noor42', password: 'k7mq3xpd2a' }])).toBe('Name,Username,Password\n"Amina ""AJ"" Noor","amina.noor42","k7mq3xpd2a"');
  });
});
