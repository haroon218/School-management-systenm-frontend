import {
  closedLabel,
  countMarks,
  emptyCounts,
  pctTone,
  percentage,
  type Register,
  registerCsv,
} from './attendance.models';

describe('attendance models', () => {
  it('counts marks and skips unmarked', () => {
    const c = countMarks(['present', 'absent', null, '', 'late', 'present']);
    expect(c).toEqual({ ...emptyCounts(), present: 2, absent: 1, late: 1, total: 4 });
  });

  it('computes percentage like the backend', () => {
    // (6 + 1 + 0.5) / (12 − 2 excused) = 75
    const c = { present: 6, absent: 1, late: 1, half_day: 1, leave: 1, excused: 2, total: 12 };
    expect(percentage(c)).toBe(75);
    expect(percentage({ ...emptyCounts(), present: 2, absent: 1, total: 3 })).toBe(66.7);
    expect(percentage(emptyCounts())).toBeNull();
    expect(percentage({ ...emptyCounts(), excused: 3, total: 3 })).toBeNull();
  });

  it('tones percentages', () => {
    expect(pctTone(95)).toBe('success');
    expect(pctTone(80)).toBe('warning');
    expect(pctTone(60)).toBe('danger');
    expect(pctTone(null)).toBe('neutral');
  });

  it('labels closed days', () => {
    expect(closedLabel('weekly_off')).toBe('Weekly off');
    expect(closedLabel('Winter break')).toBe('Winter break');
    expect(closedLabel(null)).toBe('');
  });

  it('exports the register as CSV with escaping', () => {
    const r = {
      days: [
        { date: '2026-12-01', closed_reason: null, marked: true },
        { date: '2026-12-02', closed_reason: null, marked: false },
      ],
      students: [
        {
          student_id: 's1',
          admission_no: 'GGS-1',
          full_name: 'Khan, Ali "Jr"',
          roll_no: '1',
          statuses: ['absent', ''],
          counts: { ...emptyCounts(), absent: 1, total: 1 },
          percentage: 0,
        },
      ],
    } as unknown as Register;
    const [head, row] = registerCsv(r).split('\n');
    expect(head.startsWith('Roll,Admission no,Student,01,02,Present')).toBe(true);
    expect(row).toBe('1,GGS-1,"Khan, Ali ""Jr""",A,,0,1,0,0,0,0,0');
  });
});
