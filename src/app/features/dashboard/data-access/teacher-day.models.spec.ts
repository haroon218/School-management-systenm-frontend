import { describe, expect, it } from 'vitest';
import { demoTeacherDay } from './teacher-day.demo';
import { clockOf, lessonStates, teaching } from './teacher-day.models';

describe('teacher day', () => {
  const lessons = demoTeacherDay(new Date('2026-12-07T09:00:00')).lessons;

  it('marks lessons done, now, next and later against the clock', () => {
    expect(lessonStates(lessons, '08:50')).toEqual(['done', 'now', 'later', 'later', 'later']);
    expect(lessonStates(lessons, '09:30')).toEqual(['done', 'done', 'next', 'later', 'later']);
    expect(lessonStates(lessons, '07:00')[0]).toBe('next');
    expect(lessonStates(lessons, '14:00').every((s) => s === 'done')).toBe(true);
  });

  it('leaves out lessons handed to a cover teacher', () => {
    expect(teaching(lessons).map((l) => l.period_name)).not.toContain('Period 7');
    expect(teaching(lessons)).toHaveLength(4);
  });

  it('formats the local clock', () => {
    expect(clockOf(new Date(2026, 0, 1, 7, 5))).toBe('07:05');
  });
});
