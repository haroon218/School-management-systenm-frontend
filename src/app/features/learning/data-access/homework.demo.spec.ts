import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { HomeworkDemoBackend } from './homework.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

describe('HomeworkDemoBackend', () => {
  let d: HomeworkDemoBackend;
  beforeEach(() => (d = new HomeworkDemoBackend()));

  it('sets, publishes and deletes homework', () => {
    const base = {
      section_id: 'sec-5a',
      subject_id: 'sub-math',
      title: 'Times tables',
      due_at: inDays(2),
      allow_late: false,
      attachments: [],
    };
    expect(code(() => d.save(null, { ...base, subject_id: 'sub-nope' }))).toBe('validation_failed');
    expect(code(() => d.save(null, { ...base, due_at: inDays(-3) }))).toBe('validation_failed');
    const h = d.save(null, base);
    expect(h.status).toBe('draft');
    expect(d.list({ status: 'draft' }).data.some((x) => x.id === h.id)).toBe(true);
    expect(code(() => d.review(h.id, 'st-ali', { action: 'receive' }))).toBe('not_published');
    expect(d.publish(h.id).status).toBe('published');
    expect(code(() => d.publish(h.id))).toBe('already_published');
    expect(code(() => d.save(h.id, { ...base, section_id: 'sec-5b', subject_id: 'sub-sci' }))).toBe(
      'published_locked',
    );
    d.remove(h.id);
    expect(code(() => d.homework(h.id))).toBe('not_found');
  });

  it('reviews work: paper copies, grades and returns', () => {
    const fractions = d.list({}).data.find((x) => x.title === 'Fractions worksheet')!;
    const roster = d.roster(fractions.id);
    expect(roster.find((r) => r.full_name === 'Sara Khan')!.status).toBe('submitted');
    expect(roster.find((r) => r.full_name === 'Hamza Iqbal')!.status).toBe('pending');
    expect(
      code(() => d.review(fractions.id, 'st-hamza', { action: 'return', feedback: 'x' })),
    ).toBe('not_submitted');
    expect(d.review(fractions.id, 'st-hamza', { action: 'receive' }).status).toBe('submitted');
    expect(code(() => d.review(fractions.id, 'st-hamza', { action: 'receive' }))).toBe(
      'already_submitted',
    );
    expect(code(() => d.review(fractions.id, 'st-sara', { action: 'grade', marks: 11 }))).toBe(
      'validation_failed',
    );
    const g = d.review(fractions.id, 'st-sara', { action: 'grade', marks: 9, feedback: 'Good' });
    expect(g).toMatchObject({ status: 'graded', marks: 9, feedback: 'Good' });
    expect(code(() => d.remove(fractions.id))).toBe('has_submissions');
  });

  it('lets families hand work in for their own child only', () => {
    expect(d.children().map((c) => c.student_id)).toEqual(['st-ali']);
    const mine = d.myList('st-ali').data;
    expect(mine.some((x) => x.title === 'Plant cell diagram')).toBe(false); // other section, draft
    const fractions = mine.find((x) => x.title === 'Fractions worksheet')!;
    expect(code(() => d.myList('st-sara'))).toBe('not_found');
    expect(code(() => d.submit(fractions.id, { student_id: 'st-ali', attachments: [] }))).toBe(
      'validation_failed',
    );
    const f = d.registerFile('answers.pdf', 'application/pdf', 1000);
    const r = d.submit(fractions.id, {
      student_id: 'st-ali',
      content: 'Done',
      attachments: [f.id],
    });
    expect(r.submission.status).toBe('submitted');
    expect(r.submission.attachments[0].file_name).toBe('answers.pdf');
    expect(d.myFileLink(fractions.id, 'st-ali', f.id).file_name).toBe('answers.pdf');

    const book = mine.find((x) => x.title.startsWith('Book report'))!;
    expect(book.status).toBe('graded');
    expect(code(() => d.checkOpen(book.id, 'st-ali'))).toBe('already_graded');
  });
});
