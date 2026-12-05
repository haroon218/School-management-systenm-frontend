import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { STUDENTS, fail } from './activities.demo';
import type {
  Achievement,
  AchievementFilter,
  AchievementInput,
  AwardInput,
  HousePoints,
  HouseStanding,
} from './honours.models';

const HOUSES = [
  { house_id: 'h-red', name: 'Iqbal', color: 'red' },
  { house_id: 'h-blue', name: 'Jinnah', color: 'blue' },
  { house_id: 'h-green', name: 'Sir Syed', color: 'green' },
];
/** Each demo student's house. */
const HOUSE_OF: Record<string, string> = {
  'stu-1': 'h-red',
  'stu-2': 'h-blue',
  'stu-3': 'h-green',
  'stu-4': 'h-red',
};

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

/** In-memory achievements and house points for the demo workspace (mirrors D069's rules). */
export class HonoursDemoBackend {
  private seq = 100;
  private achievements: Achievement[] = [];
  private points: (HousePoints & { mine: boolean })[] = [];

  constructor() {
    this.addAchievement({
      student_id: 'stu-1',
      title: 'Inter-school spelling bee',
      category: 'academic',
      level: 'inter_school',
      position: 'Runner-up',
      achieved_on: daysAgo(20),
    });
    this.addAchievement({
      student_id: 'stu-3',
      title: 'District football final',
      category: 'sports',
      level: 'district',
      position: 'Winner',
      achieved_on: daysAgo(9),
    });
    this.award({ house_id: 'h-red', points: 25, reason: 'Won the quiz', days: 6, mine: false });
    this.award({
      house_id: 'h-blue',
      points: 30,
      reason: 'Sports day relay',
      days: 4,
      mine: false,
    });
    this.award({
      house_id: 'h-green',
      points: 10,
      reason: 'Cleanest classroom',
      days: 2,
      mine: true,
    });
    this.award({
      house_id: 'h-red',
      points: 5,
      reason: 'Helped at the library',
      days: 1,
      mine: true,
      student_id: 'stu-1',
    });
  }

  private addAchievement(a: Partial<Achievement> & { student_id: string; title: string }): void {
    const s = STUDENTS.find((x) => x.id === a.student_id)!;
    this.achievements.unshift({
      id: `ach-${++this.seq}`,
      academic_year_id: 'year-1',
      year_name: '2026-27',
      category: 'other',
      level: 'school',
      position: '',
      achieved_on: todayIso(),
      event_id: null,
      event_title: '',
      description: '',
      show_on_report: true,
      created_at: new Date().toISOString(),
      ...a,
      student_name: s.name,
      admission_no: s.code,
    } as Achievement);
  }

  private award(p: {
    house_id: string;
    points: number;
    reason: string;
    days: number;
    mine: boolean;
    student_id?: string;
  }): void {
    const h = HOUSES.find((x) => x.house_id === p.house_id)!;
    this.points.unshift({
      id: `hp-${++this.seq}`,
      house_id: h.house_id,
      house_name: h.name,
      color: h.color,
      points: p.points,
      reason: p.reason,
      awarded_on: daysAgo(p.days),
      student_id: p.student_id ?? null,
      student_name: STUDENTS.find((s) => s.id === p.student_id)?.name ?? '',
      event_id: null,
      event_title: '',
      awarded_by_name: p.mine ? 'Demo Admin' : 'Sana Iqbal',
      can_remove: true,
      mine: p.mine,
      created_at: new Date().toISOString(),
    });
  }

  list(f: AchievementFilter): Achievement[] {
    const q = f.q?.toLowerCase() ?? '';
    return this.achievements
      .filter(
        (a) =>
          (!f.student_id || a.student_id === f.student_id) &&
          (!f.event_id || a.event_id === f.event_id) &&
          (!f.level || a.level === f.level) &&
          (!f.category || a.category === f.category) &&
          (!q || `${a.title} ${a.student_name} ${a.admission_no}`.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.achieved_on.localeCompare(a.achieved_on));
  }

  private check(input: AchievementInput): void {
    if (!STUDENTS.some((s) => s.id === input.student_id))
      throw fail(422, 'not_enrolled', "The student wasn't enrolled in that academic year.");
    if (!input.title.trim()) throw fail(422, 'validation_failed', 'Say what the achievement was.');
    if (input.achieved_on > todayIso())
      throw fail(422, 'validation_failed', "The day can't be in the future.");
  }

  create(input: AchievementInput, eventTitle = ''): Achievement {
    this.check(input);
    this.addAchievement({
      ...input,
      position: input.position ?? '',
      description: input.description ?? '',
      event_id: input.event_id ?? null,
      event_title: input.event_id ? eventTitle : '',
    });
    return this.achievements[0];
  }

  update(id: string, input: AchievementInput, eventTitle = ''): Achievement {
    const a = this.achievements.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Achievement not found.');
    if (a.student_id !== input.student_id)
      throw fail(422, 'validation_failed', 'Record a new achievement for another student.');
    this.check(input);
    Object.assign(a, {
      ...input,
      position: input.position ?? '',
      description: input.description ?? '',
      event_id: input.event_id ?? null,
      event_title: input.event_id ? eventTitle || a.event_title : '',
    });
    return a;
  }

  remove(id: string): void {
    const i = this.achievements.findIndex((x) => x.id === id);
    if (i < 0) throw fail(404, 'not_found', 'Achievement not found.');
    this.achievements.splice(i, 1);
  }

  standings(): HouseStanding[] {
    const rows = HOUSES.map((h) => ({
      ...h,
      points: this.points
        .filter((p) => p.house_id === h.house_id)
        .reduce((s, p) => s + p.points, 0),
      students: Object.values(HOUSE_OF).filter((x) => x === h.house_id).length,
      rank: 0,
    })).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    rows.forEach(
      (r, i) => (r.rank = i && r.points === rows[i - 1].points ? rows[i - 1].rank : i + 1),
    );
    return rows;
  }

  log(houseId?: string): HousePoints[] {
    return this.points
      .filter((p) => !houseId || p.house_id === houseId)
      .map(({ mine, ...p }) => ({ ...p, can_remove: mine }));
  }

  awardPoints(input: AwardInput): { id: string } {
    if (!HOUSES.some((h) => h.house_id === input.house_id))
      throw fail(422, 'invalid_house', "Choose a house of the year's branch.");
    if (!input.points || Math.abs(input.points) > 1000)
      throw fail(422, 'validation_failed', 'Give between -1000 and 1000 points, not 0.');
    if (!input.reason.trim()) throw fail(422, 'validation_failed', 'Say what the points are for.');
    if (input.student_id && HOUSE_OF[input.student_id] !== input.house_id)
      throw fail(422, 'wrong_house', 'The student belongs to another house.');
    this.award({
      house_id: input.house_id,
      points: input.points,
      reason: input.reason.trim(),
      days: 0,
      mine: true,
      student_id: input.student_id,
    });
    return { id: this.points[0].id };
  }

  removePoints(id: string): void {
    const i = this.points.findIndex((x) => x.id === id);
    if (i < 0) throw fail(404, 'not_found', 'House points not found.');
    if (!this.points[i].mine)
      throw fail(403, 'not_your_points', 'You can only take back points you gave.');
    this.points.splice(i, 1);
  }

  /** The demo guardian's child is stu-1. */
  mine(studentId: string): Achievement[] {
    if (studentId !== 'stu-1') throw fail(404, 'not_found', 'Student not found.');
    return this.list({ student_id: studentId });
  }
}
