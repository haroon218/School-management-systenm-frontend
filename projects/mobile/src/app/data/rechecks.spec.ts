import { FamilyDemo } from './demo';
import { markText } from '../pages/result.page';

describe('family rechecks (demo)', () => {
  it('asks, lists and cancels', () => {
    const d = new FamilyDemo();
    const id = d.results(d.children()[0]!.student_id).find((r) => r.kind === 'exam')!.id;
    const k = d.rechecks(id);
    if (!k.window.open) return;
    const p = k.papers.find((x) => x.eligible)!;
    expect(() => d.requestRechecks(id, [p.paper_id], '  ')).toThrow();
    const after = d.requestRechecks(id, [p.paper_id], 'Question 4 not marked');
    const asked = after.papers.find((x) => x.paper_id === p.paper_id)!;
    expect(asked.request?.status).toBe('pending');
    expect(asked.eligible).toBe(false);
    expect(() => d.requestRechecks(id, [p.paper_id], 'again')).toThrow();
    const cancelled = d.cancelRecheck(asked.request!.id);
    const back = cancelled.papers.find((x) => x.paper_id === p.paper_id)!;
    expect(back.request?.status).toBe('cancelled');
    expect(back.eligible).toBe(true);
  });

  it('writes a mark', () => {
    expect(markText(48, '', 100)).toBe('48 / 100');
    expect(markText(null, 'A', 0)).toBe('A');
    expect(markText(null, '', 100)).toBe('—');
  });
});
