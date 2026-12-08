import { HttpErrorResponse } from '@angular/common/http';
import {
  isLive,
  type Recheck,
  type RecheckList,
  type RecheckQuery,
  type RecheckResolveInput,
  type RecheckStatus,
  type RecheckWindow,
  resolveErrors,
} from './recheck.models';
import type { StudentResult } from './results.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const REASONS = [
  'The total on page 3 looks short by a few marks.',
  'Question 5 was answered but not marked.',
  'Expected a higher grade; please check the practical.',
  'Two answers seem to have been skipped while marking.',
];

/** In-memory recheck requests for the demo workspace (E9): a few requests on the published exam. */
export class RechecksDemo {
  private readonly items: Recheck[] = [];
  private readonly windows = new Map<string, Omit<RecheckWindow, 'pending'>>();

  constructor(examId: string, examName: string, results: StudentResult[]) {
    const until = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    this.windows.set(examId, { until, fee_minor: 50_000, open: true });
    const statuses: RecheckStatus[] = ['pending', 'pending', 'in_review', 'changed', 'unchanged'];
    results.slice(0, statuses.length).forEach((r, i) => {
      const subj = r.subjects.find((s) => s.status === 'sat' && s.mode === 'marks');
      if (!subj) return;
      const st = statuses[i]!;
      const before = subj.obtained;
      const created = new Date(Date.now() - (5 - i) * 86_400_000).toISOString();
      this.items.push({
        id: `rc-${i + 1}`,
        exam_id: examId,
        exam_name: examName,
        result_id: r.id,
        paper_id: `${examId}:${subj.subject_id}`,
        subject_name: subj.subject_name,
        assessment_mode: 'marks',
        max_marks: subj.max ?? 100,
        enrollment_id: r.enrollment_id,
        student_id: r.student_id,
        full_name: r.full_name,
        admission_no: r.admission_no,
        roll_no: r.roll_no,
        class_name: r.class_name,
        section_name: r.section_name,
        section_id: r.section_id ?? '',
        reason: REASONS[i % REASONS.length]!,
        status: st,
        marks_before: before,
        grade_before: '',
        marks_after:
          st === 'changed'
            ? Math.min(subj.max ?? 100, (before ?? 0) + 4)
            : st === 'unchanged'
              ? before
              : null,
        grade_after: '',
        outcome_note:
          st === 'changed'
            ? 'Totalling error corrected.'
            : st === 'unchanged'
              ? 'Marking checked; no change.'
              : '',
        reviewed_by_name: isLive(st) ? '' : 'Sana Iqbal',
        reviewed_at: isLive(st) ? null : created,
        fee_minor: 50_000,
        invoice_no: `INV-0${812 + i}`,
        requested_by_name: 'Guardian of ' + r.full_name.split(' ')[0],
        created_at: created,
        mine: i % 2 === 0,
        can_decide: isLive(st),
      });
    });
  }

  window(examId: string): RecheckWindow {
    const w = this.windows.get(examId) ?? { until: null, fee_minor: 0, open: false };
    const pending = this.items.filter((r) => r.exam_id === examId && isLive(r.status)).length;
    return { ...w, pending };
  }

  setWindow(examId: string, status: string, until: string | null, fee: number): RecheckWindow {
    if (status === 'locked') throw fail(409, 'results_locked', 'These results are locked.');
    if (status !== 'computed' && status !== 'published')
      throw fail(
        409,
        'recheck_not_published',
        'Open rechecks once the results are computed or published.',
      );
    if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until))
      throw fail(422, 'validation', 'Use a date like 2026-12-31.');
    if (fee < 0 || fee > 100_000_000)
      throw fail(422, 'validation', 'Enter a fee between 0 and 1,000,000.');
    const today = new Date().toISOString().slice(0, 10);
    this.windows.set(examId, {
      until: until || null,
      fee_minor: fee,
      open: !!until && status === 'published' && today <= until,
    });
    return this.window(examId);
  }

  list(q: RecheckQuery = {}): RecheckList {
    const rows = this.items.filter((r) => !q.exam_id || r.exam_id === q.exam_id);
    const counts: RecheckList['counts'] = {};
    for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
    const s = q.status ?? '';
    const items = rows
      .filter(
        (r) =>
          !s ||
          r.status === s ||
          (s === 'open' && isLive(r.status)) ||
          (s === 'closed' && !isLive(r.status)),
      )
      .sort(
        (a, b) =>
          Number(isLive(b.status)) - Number(isLive(a.status)) ||
          a.created_at.localeCompare(b.created_at),
      );
    return { items, counts };
  }

  private get(id: string): Recheck {
    const r = this.items.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Recheck request not found.');
    return r;
  }

  review(id: string): Recheck {
    const r = this.get(id);
    if (r.status === 'pending') r.status = 'in_review';
    else if (r.status !== 'in_review')
      throw fail(409, 'recheck_decided', 'This recheck has already been decided.');
    return r;
  }

  resolve(id: string, input: RecheckResolveInput): Recheck {
    const r = this.get(id);
    if (!isLive(r.status))
      throw fail(409, 'recheck_decided', 'This recheck has already been decided.');
    const errs = Object.values(resolveErrors(input, r));
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    r.status = input.outcome;
    r.outcome_note = input.note.trim();
    r.reviewed_by_name = 'You';
    r.reviewed_at = new Date().toISOString();
    r.can_decide = false;
    if (input.outcome === 'changed') {
      r.marks_after = input.marks_obtained ?? null;
      r.grade_after = input.grade ?? '';
    } else {
      r.marks_after = r.marks_before;
      r.grade_after = r.grade_before;
    }
    return r;
  }
}
