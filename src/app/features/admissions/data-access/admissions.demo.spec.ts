import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { AdmissionsDemoBackend } from './admissions.demo';
import { OPEN, type ApplicationInput } from './admissions.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error?.code;
  }
  return null;
};

const app = (p: Partial<ApplicationInput> = {}): ApplicationInput => ({
  branch_id: 'b-main',
  class_id: 'cls-1',
  first_name: 'Zara',
  last_name: 'Malik',
  dob: '2019-03-03',
  gender: 'female',
  guardian_name: 'Adeel Malik',
  guardian_relationship: 'father',
  guardian_phone: '0300 1112223',
  ...p,
});

describe('AdmissionsDemoBackend', () => {
  it('follows up an enquiry and turns it into an application', () => {
    const d = new AdmissionsDemoBackend();
    const e = d.saveEnquiry(null, {
      branch_id: 'b-main',
      student_name: 'Zara Malik',
      guardian_name: 'Adeel Malik',
      phone: '0300 1112223',
      source: 'website',
      class_id: 'cls-1',
    });
    expect(e.status).toBe('new');
    const f = d.addFollowup(e.id, {
      mode: 'call',
      note: 'Booked a visit',
      next_follow_up: '2099-01-01',
    });
    expect(f.status).toBe('contacted');
    expect(f.followups).toHaveLength(1);
    expect(code(() => d.setEnquiryStatus(e.id, 'lost', ''))).toBe('validation_failed');

    const a = d.createApp(app({ enquiry_id: e.id }));
    expect(a.status).toBe('submitted');
    expect(a.fee_minor).toBe(150_000);
    expect(d.enquiry(e.id)).toMatchObject({
      status: 'applied',
      application_no: a.application_no,
      next_follow_up: null,
    });
    expect(code(() => d.deleteEnquiry(e.id))).toBe('enquiry_applied');
    expect(code(() => d.createApp(app()))).toBe('duplicate_application');
  });

  it('runs an application through test, decision and enrolment with a seat check', () => {
    const d = new AdmissionsDemoBackend();
    const a = d.createApp(app({ class_id: 'cls-2' }));
    expect(d.scheduleTest(a.id, '2099-01-05T09:00:00Z', 'Hall').status).toBe('test_scheduled');
    expect(code(() => d.recordScore(a.id, 90, 80, null))).toBe('validation_failed');
    expect(d.recordScore(a.id, 72.5, 100, 'Good').test_score).toBe(72.5);
    // Class 2 is full (30/30).
    expect(code(() => d.decide(a.id, { status: 'accepted' }))).toBe('class_full');
    expect(d.decide(a.id, { status: 'accepted', override_capacity: true }).status).toBe('accepted');
    const enrolled = d.enrol(a.id, {});
    expect(enrolled.status).toBe('enrolled');
    expect(enrolled.admission_no).toMatch(/^ADM-/);
    expect(code(() => d.withdraw(a.id, null))).toBe('application_closed');
    expect(d.summary('b-main').applications.enrolled).toBe(2);
  });

  it('serves the public form and takes an online application', () => {
    const d = new AdmissionsDemoBackend();
    const f = d.publicForm('greenfield', 'main');
    expect(f.open).toBe(true);
    expect(f.classes.map((c) => c.name)).toContain('Class 1');
    expect(code(() => d.publicForm('nope', 'main'))).toBe('not_found');
    expect(
      code(() => d.publicApply('greenfield', 'main', app({ answers: { religion: 'Islam' } }))),
    ).toBe('validation_failed');
    const r = d.publicApply(
      'greenfield',
      'main',
      app({ answers: { religion: 'Islam', consent: true, junk: 'x' } }),
    );
    expect(r.application_no).toMatch(/^APP-/);
    const online = d.appList({ source: 'online', q: 'zara' }).items[0];
    expect(d.app(online.id).answers).toEqual({ religion: 'Islam', consent: true });

    d.saveForm('b-main', { ...d.form('b-main'), is_open: false });
    expect(d.publicForm('greenfield', 'MAIN')).toMatchObject({
      open: false,
      classes: [],
      fields: [],
    });
    expect(code(() => d.publicApply('greenfield', 'main', app({ first_name: 'Other' })))).toBe(
      'admissions_closed',
    );
  });

  it('keeps documents on open applications and attaches online uploads on apply', () => {
    const d = new AdmissionsDemoBackend();
    const id = d.appList({}).items.find((a) => OPEN.includes(a.status))!.id;
    const doc = d.addDocument(id, 'medical', 'f-1', 'x.pdf');
    expect(d.documents(id)).toEqual([doc]);
    expect(code(() => d.addDocument(id, 'other', 'f-1'))).toBe('not_ready');
    d.removeDocument(id, doc.id);
    expect(d.documents(id)).toEqual([]);

    expect(
      code(() =>
        d.publicApply(
          'greenfield',
          'main',
          app({
            answers: { religion: 'Islam', consent: true },
            documents: [{ type: 'photo', file_id: 'nope' }],
          }),
        ),
      ),
    ).toBe('not_ready');
    const up = d.publicUpload('greenfield', 'main', {
      file_name: 'b.pdf',
      mime: 'application/pdf',
      size_bytes: 10,
    });
    expect(
      code(() =>
        d.publicUpload('greenfield', 'main', {
          file_name: 'x.svg',
          mime: 'image/svg+xml',
          size_bytes: 1,
        }),
      ),
    ).toBe('validation_failed');
    d.publicApply(
      'greenfield',
      'main',
      app({
        first_name: 'Docs',
        answers: { religion: 'Islam', consent: true },
        documents: [{ type: 'birth_certificate', file_id: up.file_id }],
      }),
    );
    const online = d.appList({ source: 'online', q: 'docs' }).items[0];
    expect(d.documents(online.id).map((x) => x.file_name)).toEqual(['b.pdf']);
  });
});
