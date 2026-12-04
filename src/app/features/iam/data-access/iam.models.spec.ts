import { actionLabel, auditDiff, humanize, moduleOf } from './iam.models';
import { cleanAssignments } from '../components/role-assignments';
import { togglePermissions } from '../components/permission-matrix';

describe('iam helpers', () => {
  it('labels audit actions and entity types', () => {
    expect(actionLabel('iam.user.roles_change')).toBe('User roles change');
    expect(actionLabel('school.academic_year.close')).toBe('Academic year close');
    expect(actionLabel('odd')).toBe('Odd');
    expect(humanize('academic_year')).toBe('Academic year');
    expect(moduleOf('fees.invoice.view')).toBe('fees');
  });

  it('diffs before/after with changed fields first', () => {
    const rows = auditDiff(
      { name: 'A', status: 'active', tags: ['x'] },
      { name: 'A', status: 'suspended', tags: ['x', 'y'], phone: '+92' },
    );
    expect(rows.map((r) => [r.key, r.changed])).toEqual([
      ['phone', true],
      ['status', true],
      ['tags', true],
      ['name', false],
    ]);
    expect(auditDiff(null, null)).toEqual([]);
    expect(auditDiff(null, { a: 1 })[0]).toEqual({
      key: 'a',
      before: undefined,
      after: 1,
      changed: true,
    });
  });

  it('cleans role assignments (empty rows, duplicates)', () => {
    expect(cleanAssignments([{ role_id: '', branch_id: null }])).toBeNull();
    expect(
      cleanAssignments([
        { role_id: 'r1', branch_id: null },
        { role_id: 'r1', branch_id: null },
        { role_id: 'r1', branch_id: 'b1' },
        { role_id: '', branch_id: 'b1' },
      ]),
    ).toEqual([
      { role_id: 'r1', branch_id: null },
      { role_id: 'r1', branch_id: 'b1' },
    ]);
  });

  it('toggles permissions keeping a sorted unique list', () => {
    expect(togglePermissions(['b', 'a'], ['c', 'a'], true)).toEqual(['a', 'b', 'c']);
    expect(togglePermissions(['a', 'b', 'c'], ['a', 'c'], false)).toEqual(['b']);
  });
});
