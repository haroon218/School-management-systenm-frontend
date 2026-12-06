import { describe, expect, it } from 'vitest';
import { csvMoney, csvName, safeCell, toCsv } from './csv';

describe('csv', () => {
  it('neutralises formulas but keeps numbers', () => {
    expect(safeCell('=HYPERLINK(1)')).toBe("'=HYPERLINK(1)");
    expect(safeCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(safeCell('+cmd')).toBe("'+cmd");
    expect(safeCell('-1250.50')).toBe('-1250.50');
    expect(safeCell('+92300')).toBe('+92300');
    expect(safeCell('-')).toBe('-');
    expect(safeCell('Ali')).toBe('Ali');
  });

  it('writes a BOM, CRLF lines and quotes where needed', () => {
    expect(
      toCsv([
        ['Name', 'Note'],
        ['Ali, Khan', 'said "hi"'],
        [null, 3],
      ]),
    ).toBe('﻿Name,Note\r\n"Ali, Khan","said ""hi"""\r\n,3\r\n');
  });

  it('names files and formats money like the API', () => {
    expect(csvName('students', new Date('2026-12-06T10:00:00Z'))).toBe('students-2026-12-06.csv');
    expect(csvMoney(125050)).toBe('1250.50');
    expect(csvMoney(-5)).toBe('-0.05');
  });
});
