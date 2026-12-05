import { describe, expect, it } from 'vitest';
import {
  isFever,
  outcomeLabel,
  outcomeTone,
  parseTemperature,
  splitList,
  temperature,
} from './health.models';

describe('health models', () => {
  it('formats tenths of a degree', () => {
    expect(temperature(382)).toBe('38.2 °C');
    expect(temperature(370)).toBe('37.0 °C');
    expect(temperature(null)).toBe('');
  });

  it('parses typed temperatures', () => {
    expect(parseTemperature('38.2')).toBe(382);
    expect(parseTemperature('38,2')).toBe(382);
    expect(parseTemperature('37')).toBe(370);
    expect(parseTemperature('  ')).toBeNull();
    expect(parseTemperature('hot')).toBeNaN();
    expect(parseTemperature('38.25')).toBeNaN();
  });

  it('flags a fever from 38.0 °C', () => {
    expect(isFever(379)).toBe(false);
    expect(isFever(380)).toBe(true);
    expect(isFever(null)).toBe(false);
  });

  it('splits, trims and de-duplicates lists', () => {
    expect(splitList(' Peanuts, bee  stings,\npeanuts ,, ')).toEqual(['Peanuts', 'bee stings']);
    expect(splitList('')).toEqual([]);
  });

  it('labels outcomes', () => {
    expect(outcomeLabel('sent_home')).toBe('Sent home');
    expect(outcomeTone('sent_home')).toBe('warning');
    expect(outcomeTone('returned_to_class')).toBe('success');
    expect(outcomeLabel('other')).toBe('other');
  });
});
