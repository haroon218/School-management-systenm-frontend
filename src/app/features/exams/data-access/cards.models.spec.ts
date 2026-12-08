import { describe, expect, it } from 'vitest';
import {
  ackLine,
  bandLabel,
  bankErrors,
  type BankRemark,
  BUILTIN_BLOCKS,
  bulkPayload,
  layoutErrors,
  layoutPayload,
  layoutSummary,
  moveBlock,
  remarkDrafts,
  remarkTooLong,
  sectionsOf,
  suggestRemarks,
  toggleBlock,
  toLayoutInput,
} from './cards.models';
import { ExamsDemoBackend } from './exams.demo';
import type { StudentResult } from './results.models';

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as { error?: { code?: string } }).error?.code ?? 'thrown';
  }
  return 'none';
};

const B = 'b-main';
const Y = 'y-2627';

describe('report card layouts', () => {
  it('starts a new layout from the built-in blocks and default signatures', () => {
    const f = toLayoutInput(null);
    expect(f.blocks).toEqual(BUILTIN_BLOCKS);
    expect(f.signatures).toEqual(['Class teacher', 'Principal', 'Parent / guardian']);
    expect(layoutErrors({ ...f, name: 'Standard' })).toEqual({});
  });

  it('checks the name, blocks, wording and signatures like the server', () => {
    const f = toLayoutInput(null);
    expect(layoutErrors({ ...f, name: ' ' }).name).toBeTruthy();
    expect(layoutErrors({ ...f, name: 'x', blocks: [] }).blocks).toMatch(/at least one/);
    expect(layoutErrors({ ...f, name: 'x', blocks: ['remarks', 'signatures'] }).blocks).toMatch(
      /marks table or the summary/,
    );
    expect(layoutErrors({ ...f, name: 'x', heading: 'h'.repeat(81) }).heading).toBeTruthy();
    expect(
      layoutErrors({ ...f, name: 'x', footer_note: 'f'.repeat(301) }).footer_note,
    ).toBeTruthy();
    expect(
      layoutErrors({ ...f, name: 'x', signatures: ['a', 'b', 'c', 'd', 'e'] }).signatures,
    ).toMatch(/up to 4/);
    expect(layoutErrors({ ...f, name: 'x', signatures: ['s'.repeat(41)] }).signatures).toMatch(
      /40/,
    );
    // Blank labels don't count.
    expect(layoutErrors({ ...f, name: 'x', signatures: ['a', ' ', '', 'b', ''] })).toEqual({});
    expect(layoutPayload({ ...f, name: ' Junior ', signatures: ['a', ' ', 'b '] })).toMatchObject({
      name: 'Junior',
      signatures: ['a', 'b'],
    });
  });

  it('turns blocks on at their natural place and moves sections', () => {
    let b = toggleBlock(['marks', 'remarks', 'signatures'], 'graph');
    expect(b).toEqual(['marks', 'graph', 'remarks', 'signatures']);
    b = toggleBlock(b, 'rank');
    expect(b).toEqual(['marks', 'graph', 'remarks', 'signatures', 'rank']);
    expect(sectionsOf(b)).toEqual(['marks', 'graph', 'remarks', 'signatures']);
    expect(toggleBlock(b, 'graph')).toEqual(['marks', 'remarks', 'signatures', 'rank']);
    // Moving keeps the summary cells and stops at the ends.
    expect(moveBlock(b, 'remarks', -1)).toEqual([
      'marks',
      'remarks',
      'graph',
      'signatures',
      'rank',
    ]);
    expect(moveBlock(b, 'marks', -1)).toBe(b);
    expect(moveBlock(b, 'signatures', 1)).toBe(b);
    expect(moveBlock(b, 'rank', 1)).toBe(b);
    expect(layoutSummary({ blocks: ['summary', 'graph', 'rank'] })).toBe('Summary · Subject graph');
  });
});

describe('remarks bank', () => {
  const bank: BankRemark[] = [
    { id: '1', body: 'Outstanding', kind: 'both', min_percent: 90, max_percent: 100 },
    { id: '2', body: 'Keep it up', kind: 'teacher', min_percent: 70, max_percent: 89.99 },
    { id: '3', body: 'Well done', kind: 'principal', min_percent: 70, max_percent: 100 },
  ];

  it('suggests remarks whose band holds the percentage and whose kind matches', () => {
    expect(suggestRemarks(bank, 90, 'teacher').map((b) => b.id)).toEqual(['1']);
    expect(suggestRemarks(bank, 90, 'principal').map((b) => b.id)).toEqual(['1', '3']);
    expect(suggestRemarks(bank, 89.99, 'teacher').map((b) => b.id)).toEqual(['2']);
    expect(suggestRemarks(bank, 50, 'teacher')).toEqual([]);
    expect(bandLabel(bank[1]!)).toBe('70–89.99%');
  });

  it('checks a remark and its band', () => {
    const ok = { body: 'Good', kind: 'both' as const, min_percent: 0, max_percent: 100 };
    expect(bankErrors(ok)).toEqual({});
    expect(bankErrors({ ...ok, body: ' ' }).body).toBeTruthy();
    expect(bankErrors({ ...ok, body: 'x'.repeat(301) }).body).toBeTruthy();
    expect(bankErrors({ ...ok, min_percent: 80, max_percent: 10 }).max_percent).toMatch(/at least/);
    expect(bankErrors({ ...ok, min_percent: NaN }).min_percent).toBeTruthy();
    expect(bankErrors({ ...ok, max_percent: 101 }).max_percent).toBeTruthy();
  });
});

describe('bulk remarks', () => {
  const r = (id: string, t = '', p = ''): StudentResult =>
    ({ id, teacher_remarks: t, principal_remarks: p, percentage: 50 }) as StudentResult;

  it('sends only changed rows and fields, trimmed', () => {
    const rs = [r('a', 'Good'), r('b'), r('c', 'Same', 'P')];
    const d = remarkDrafts(rs);
    d[0]!.teacher_remarks = 'Good '; // only whitespace: unchanged
    d[1]!.principal_remarks = ' Well done ';
    d[2]!.teacher_remarks = '';
    expect(bulkPayload(d, rs)).toEqual([
      { result_id: 'b', principal_remarks: 'Well done' },
      { result_id: 'c', teacher_remarks: '' },
    ]);
    d[1]!.teacher_remarks = 'x'.repeat(501);
    expect([...remarkTooLong(d)]).toEqual(['b']);
  });

  it('describes acknowledgements', () => {
    expect(ackLine(0, 0)).toBe('');
    expect(ackLine(12, 30)).toBe('12 of 30 families have acknowledged the report card.');
    expect(ackLine(0, 1)).toBe('0 of 1 family has acknowledged the report card.');
    expect(ackLine(3, 3)).toBe('Every family has acknowledged the report card.');
  });
});

describe('demo report card designer', () => {
  it('keeps one default layout and moves class levels between layouts', () => {
    const d = new ExamsDemoBackend();
    const [std, junior] = d.listLayouts();
    expect(std!.is_default).toBe(true);
    expect(junior!.class_level_ids).toEqual(['lvl-junior']);
    expect(code(() => d.deleteLayout(std!.id))).toBe('default_layout');
    expect(code(() => d.saveLayout(std!.id, { ...toLayoutInput(std!), is_default: false }))).toBe(
      'default_layout',
    );
    expect(code(() => d.saveLayout(null, { ...toLayoutInput(null), name: 'junior school' }))).toBe(
      'name_taken',
    );
    const next = d.saveLayout(null, {
      ...toLayoutInput(null),
      name: 'Primary',
      is_default: true,
      blocks: ['summary', 'signatures'],
      signatures: [],
      class_level_ids: ['lvl-junior'],
    });
    expect(next.signatures).toEqual(['Class teacher', 'Principal', 'Parent / guardian']);
    const all = d.listLayouts();
    expect(all.filter((l) => l.is_default).map((l) => l.id)).toEqual([next.id]);
    expect(all.find((l) => l.id === junior!.id)!.class_level_ids).toEqual([]);
  });

  it('prints report cards with the class level’s layout, issue date and grade key', () => {
    const d = new ExamsDemoBackend();
    const exam = d.list(B, Y).find((e) => e.status === 'published')!;
    const sheet = d.examResults(exam.id);
    expect(sheet.report_issue_date).toBeNull();
    const r = sheet.results[0]!;
    let card = d.reportCard(r.id);
    expect(card.layout!.name).toBe('Junior school');
    expect(card.layout!.blocks).toContain('graph');
    expect(card.issued_on).toBe(r.published_at!.slice(0, 10));
    expect(card.grade_key!.length).toBeGreaterThan(2);
    expect(code(() => d.setIssueDate(exam.id, '14/03/2026'))).toBe('validation');
    d.setIssueDate(exam.id, '2026-03-14');
    expect(d.examResults(exam.id).report_issue_date).toBe('2026-03-14');
    card = d.reportCard(r.id);
    expect(card.issued_on).toBe('2026-03-14');
    d.deleteLayout('rcl-junior');
    expect(d.reportCard(r.id).layout!.name).toBe('Standard');
  });

  it('saves bulk remarks all or none and manages the bank', () => {
    const d = new ExamsDemoBackend();
    const exam = d.list(B, Y).find((e) => e.status === 'published')!;
    const [a, b] = d.examResults(exam.id).results;
    expect(code(() => d.bulkRemarks([]))).toBe('validation');
    expect(
      code(() =>
        d.bulkRemarks([
          { result_id: a!.id, teacher_remarks: 'ok' },
          { result_id: b!.id, teacher_remarks: 'x'.repeat(501) },
        ]),
      ),
    ).toBe('validation');
    expect(d.result(a!.id).teacher_remarks).not.toBe('ok');
    expect(
      d.bulkRemarks([
        { result_id: a!.id, teacher_remarks: ' Good term ' },
        { result_id: b!.id, principal_remarks: 'Well done' },
      ]),
    ).toEqual({ updated: 2 });
    expect(d.result(a!.id).teacher_remarks).toBe('Good term');
    expect(d.bulkRemarks([{ result_id: a!.id, teacher_remarks: 'Good term' }])).toEqual({
      updated: 0,
    });

    const added = d.saveBankRemark(null, {
      body: ' Great ',
      kind: 'teacher',
      min_percent: 95,
      max_percent: 100,
    });
    expect(added.body).toBe('Great');
    expect(d.remarkBank()[0]!.max_percent).toBe(100);
    expect(code(() => d.saveBankRemark(null, { ...added, min_percent: 99, max_percent: 1 }))).toBe(
      'validation',
    );
    d.deleteBankRemark(added.id);
    expect(code(() => d.deleteBankRemark(added.id))).toBe('not_found');
  });
});
