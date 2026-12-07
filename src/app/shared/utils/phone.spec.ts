import { phoneQuery, toE164 } from './phone';

describe('toE164', () => {
  it('keeps international numbers', () => expect(toE164('+923001234567')).toBe('+923001234567'));
  it('converts local Pakistani numbers', () =>
    expect(toE164('0300 123-4567')).toBe('+923001234567'));
  it('converts 00 prefixes', () => expect(toE164('00923001234567')).toBe('+923001234567'));
  it('adds the plus to a country-code number', () =>
    expect(toE164('923001234567')).toBe('+923001234567'));
  it('leaves what it cannot read', () => expect(toE164('abc')).toBe('abc'));
  it('leaves empty input', () => expect(toE164('  ')).toBe(''));
});

describe('phoneQuery', () => {
  it('turns a typed number into digits both stored forms contain', () => {
    expect(phoneQuery('0300 456-7890')).toBe('3004567890');
    expect(phoneQuery('+92 300 4567890')).toBe('923004567890');
  });
  it('leaves names and short numbers alone', () => {
    expect(phoneQuery('Imran')).toBe('Imran');
    expect(phoneQuery('012')).toBe('012');
  });
});
