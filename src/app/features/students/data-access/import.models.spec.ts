import {
  autoMap,
  checkMapping,
  errorsByRow,
  mappingOverrides,
  parseCsv,
  TEMPLATE_CSV,
} from './import.models';
import { normDate } from './students.demo';

describe('import models', () => {
  it('parseCsv handles quotes, CRLF, BOM and blank lines', () => {
    const r = parseCsv('﻿Name,Address\r\n"Khan, Ali","He said ""hi"""\r\n\r\n,\nSara,Lahore');
    expect(r.headers).toEqual(['Name', 'Address']);
    expect(r.rows).toEqual([
      ['Khan, Ali', 'He said "hi"'],
      ['Sara', 'Lahore'],
    ]);
    expect(parseCsv(TEMPLATE_CSV).rows.length).toBe(2);
  });

  it('autoMap mirrors the backend aliases; first column wins', () => {
    expect(
      autoMap(['Student Name', 'Date of Birth', 'Sex', 'Grade', 'Roll', 'Name', 'Notes']),
    ).toEqual({
      'Student Name': 'name',
      'Date of Birth': 'dob',
      Sex: 'gender',
      Grade: 'class',
      Roll: 'roll_no',
      Name: '',
      Notes: '',
    });
  });

  it('checkMapping requires name, dob and gender, rejects duplicates', () => {
    expect(checkMapping({ a: 'name', b: 'dob', c: 'gender' })).toBeNull();
    expect(checkMapping({ a: 'first_name', b: 'dob' })).toMatch(/Gender/);
    expect(checkMapping({ b: 'dob', c: 'gender' })).toMatch(/name/);
    expect(checkMapping({ a: 'name', b: 'dob', c: 'gender', d: 'dob' })).toMatch(/more than one/);
    expect(checkMapping({ a: 'name', b: 'dob', c: 'gender', d: 'section' })).toMatch(/Class/);
  });

  it('mappingOverrides sends only changes from the automatic mapping', () => {
    const h = ['Name', 'DOB', 'Sex', 'Notes'];
    expect(mappingOverrides(h, autoMap(h))).toBeUndefined();
    expect(mappingOverrides(h, { ...autoMap(h), Notes: 'medical_notes', Sex: '' })).toEqual({
      Notes: 'medical_notes',
      Sex: '',
    });
  });

  it('errorsByRow groups and sorts', () => {
    const g = errorsByRow([
      { row: 5, code: 'a', message: 'x' },
      { row: 3, code: 'b', message: 'y' },
      { row: 5, code: 'c', message: 'z' },
    ]);
    expect(g.map((x) => [x.row, x.errors.length])).toEqual([
      [3, 1],
      [5, 2],
    ]);
  });

  it('normDate reads day-first dates and rejects impossible ones', () => {
    expect(normDate('14/03/2017')).toBe('2017-03-14');
    expect(normDate('4-3-2017')).toBe('2017-03-04');
    expect(normDate('2017-03-14')).toBe('2017-03-14');
    expect(normDate('31/02/2017')).toBe('');
    expect(normDate('03/14/2017')).toBe('');
  });
});
