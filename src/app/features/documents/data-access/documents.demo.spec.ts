import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { DEMO_SLUG, DocumentsDemoBackend } from './documents.demo';
import { emptyTemplate } from './documents.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error?.code;
  }
  return null;
};

describe('DocumentsDemoBackend', () => {
  it('seeds starter templates and a register with one revoked certificate', () => {
    const d = new DocumentsDemoBackend();
    expect(d.listTemplates(true).map((t) => t.type)).toEqual(['bonafide', 'character', 'leaving']);
    const all = d.list({ branch_id: 'b-main' }).items;
    expect(all.length).toBe(3);
    expect(d.list({ branch_id: 'b-main', state: 'revoked' }).items.length).toBe(1);
    expect(d.installStarters().length).toBe(3);
  });

  it('issues with serials, custom values and verification, then revokes', () => {
    const d = new DocumentsDemoBackend();
    const bona = d.listTemplates(false).find((t) => t.type === 'bonafide')!;
    const req = {
      template_id: bona.id,
      branch_id: 'b-main',
      student_ids: ['s-102', 's-103'],
      custom: {},
    };
    expect(code(() => d.issue(req))).toBe('validation_failed');
    expect(code(() => d.issue({ ...req, student_ids: ['s-201'], custom: { purpose: 'x' } }))).toBe(
      'validation_failed',
    );
    const out = d.issue({ ...req, custom: { purpose: 'a scholarship' } }).items;
    expect(out.map((i) => i.serial_no)).toEqual(['CRT-00004', 'CRT-00005']);
    const det = d.get(out[0].id);
    expect(det.html).toContain('Bilal Ahmed, son of Tariq Ahmed');
    expect(det.html).toContain('a scholarship');
    expect(d.verify(DEMO_SLUG, out[0].verification_code.toLowerCase()).status).toBe('valid');
    expect(code(() => d.verify('other', out[0].verification_code))).toBe('not_found');
    d.revoke(out[0].id, 'Wrong class');
    expect(d.verify(DEMO_SLUG, out[0].verification_code).status).toBe('revoked');
    expect(d.get(out[0].id).html).toContain('REVOKED');
    expect(code(() => d.revoke(out[0].id, 'again'))).toBe('already_revoked');
    expect(d.bulkHtml(out.map((o) => o.id)).match(/class="cert"/g)?.length).toBe(2);
  });

  it('keeps template names unique and refuses switched-off templates', () => {
    const d = new DocumentsDemoBackend();
    const t = { ...emptyTemplate(), name: 'bonafide CERTIFICATE', title: 'T', body: 'x' };
    expect(code(() => d.saveTemplate(null, t))).toBe('template_name_taken');
    const mine = d.saveTemplate(null, { ...t, name: 'Award', is_active: false });
    expect(
      code(() =>
        d.issue({ template_id: mine.id, branch_id: 'b-main', student_ids: ['s-101'], custom: {} }),
      ),
    ).toBe('template_inactive');
    expect(
      d.preview({ template: { ...t, body: '{{custom.why}}' }, branch_id: 'b-main' }).html,
    ).toContain('[why]');
    d.deleteTemplate(mine.id);
    expect(d.listTemplates(true).some((x) => x.id === mine.id)).toBe(false);
  });
});
