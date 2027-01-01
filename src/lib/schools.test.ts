import { cleanCode, suggestCode, validCode } from './schools';

it('suggests codes from school names', () => {
  expect(suggestCode('Juja Preparatory School')).toBe('JPS');
  expect(suggestCode('Kiunyu Primary School')).toBe('KPS');
  expect(suggestCode('Mary Hill School')).toBe('MHS');
  expect(suggestCode('Mary Hill School', ['MHS'])).toBe('MHS2');
});
it('cleans and checks typed codes', () => {
  expect(cleanCode('jp s-1')).toBe('JPS1');
  expect(validCode('J')).toBe(false);
});
