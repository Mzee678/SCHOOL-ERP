import { MIN_SEARCH, cleanSearch } from './search';

describe('cleanSearch', () => {
  it('keeps ordinary names and codes as they are', () => {
    expect(cleanSearch('Amina Noor')).toBe('Amina Noor');
    expect(cleanSearch('amina.noor08')).toBe('amina.noor08');
    expect(cleanSearch('JPS-0001')).toBe('JPS-0001');
  });
  it('removes characters that mean something in a database filter', () => {
    expect(cleanSearch('a,b(c)%d*e\\f"g\'h:i;j')).toBe('a b c d e f g h i j');
  });
  it('cannot be used to add a second filter', () => {
    expect(cleanSearch('x),role.eq.admin,(y')).toBe('x role.eq.admin y');
  });
  it('trims, collapses spaces and limits the length', () => {
    expect(cleanSearch('   a    b   ')).toBe('a b');
    expect(cleanSearch('x'.repeat(200))).toHaveLength(60);
    expect(cleanSearch('   ')).toBe('');
  });
  it('knows the shortest search worth running', () => expect(MIN_SEARCH).toBe(2));
});
