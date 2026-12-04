import { checkBands, fromMinor, sequencePreview, toMinor } from './setup.models';

describe('setup models', () => {
  it('previews sequence numbers like the backend', () => {
    expect(sequencePreview('GGS-', 1043, 5)).toBe('GGS-01043');
    expect(sequencePreview('', 7, 1)).toBe('7');
    expect(sequencePreview('R', 0, 3)).toBe('R001');
    expect(sequencePreview('R', 123456, 3)).toBe('R123456');
  });

  it('parses money text into minor units without floats', () => {
    expect(toMinor('1,250.5')).toBe(125050);
    expect(toMinor('0.01')).toBe(1);
    expect(toMinor(' 300 ')).toBe(30000);
    expect(toMinor('1.234')).toBeNull();
    expect(toMinor('-5')).toBeNull();
    expect(toMinor('abc')).toBeNull();
    expect(toMinor('')).toBeNull();
  });

  it('formats minor units for inputs', () => {
    expect(fromMinor(125050)).toBe('1250.50');
    expect(fromMinor(30000)).toBe('300');
    expect(fromMinor(5)).toBe('0.05');
    expect(fromMinor(toMinor('19.99')!)).toBe('19.99');
  });

  it('validates grading bands', () => {
    const ok = [
      { grade: 'A', min: 80 },
      { grade: 'F', min: 0 },
    ];
    expect(checkBands(ok)).toBeNull();
    expect(checkBands([])).toMatch(/at least one/);
    expect(checkBands([{ grade: ' ', min: 0 }])).toMatch(/needs a grade/);
    expect(checkBands([{ grade: 'A', min: 101 }])).toMatch(/0 to 100/);
    expect(checkBands([{ grade: 'A', min: 2.5 }])).toMatch(/whole/);
    expect(checkBands([...ok, { grade: 'B', min: 80 }])).toMatch(/share/);
    expect(checkBands([{ grade: 'A', min: 50 }])).toMatch(/start at 0/);
  });
});
