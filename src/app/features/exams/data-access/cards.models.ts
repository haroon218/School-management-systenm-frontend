/**
 * Report card designer (E7, D100): layouts per class level (which blocks print, in what order), a bank of
 * ready-made remarks, bulk remarks entry, the issue date and parents' acknowledgement.
 */
import type { StudentResult } from './results.models';

export type CardBlock =
  | 'marks'
  | 'graded'
  | 'summary'
  | 'rank'
  | 'attendance'
  | 'graph'
  | 'co_scholastic'
  | 'achievements'
  | 'remarks'
  | 'grade_key'
  | 'signatures';

export const BLOCK: Record<CardBlock, { label: string; hint: string }> = {
  marks: {
    label: 'Marks table',
    hint: 'Every marks subject with max, pass, obtained, % and grade.',
  },
  summary: { label: 'Summary', hint: 'Percentage, grade and result (or GPA).' },
  rank: { label: 'Positions', hint: 'Section and class position, shown in the summary.' },
  attendance: { label: 'Attendance', hint: 'Attendance %, shown in the summary.' },
  graph: { label: 'Subject graph', hint: 'A bar per subject; failing subjects stand out.' },
  graded: { label: 'Graded subjects', hint: 'Subjects marked with a grade only.' },
  co_scholastic: { label: 'Co-scholastic', hint: 'Discipline, art, sports and other areas.' },
  achievements: { label: 'Achievements', hint: 'Competitions and awards this year.' },
  remarks: { label: 'Remarks', hint: "Class teacher's and principal's remarks." },
  grade_key: { label: 'Grade key', hint: 'The grading scale, so parents can read the grades.' },
  signatures: { label: 'Signatures', hint: 'Signature lines at the bottom.' },
};

/** Blocks printed as sections, in a layout's order. Rank and attendance are cells of the summary instead. */
export const SECTION_BLOCKS: CardBlock[] = [
  'marks',
  'summary',
  'graph',
  'graded',
  'co_scholastic',
  'achievements',
  'remarks',
  'grade_key',
  'signatures',
];
export const SUMMARY_CELLS: CardBlock[] = ['rank', 'attendance'];

/** The built-in layout: today's report card. */
export const BUILTIN_BLOCKS: CardBlock[] = [
  'marks',
  'summary',
  'rank',
  'attendance',
  'graded',
  'co_scholastic',
  'achievements',
  'remarks',
  'signatures',
];
export const DEFAULT_SIGNATURES = ['Class teacher', 'Principal', 'Parent / guardian'];

/** What a report card prints (`id` null = the built-in layout). */
export interface CardLayout {
  id: string | null;
  name: string;
  blocks: CardBlock[];
  heading: string;
  footer_note: string;
  signatures: string[];
}

export interface LayoutInput {
  name: string;
  is_default: boolean;
  blocks: CardBlock[];
  heading: string;
  footer_note: string;
  signatures: string[];
  class_level_ids: string[];
}

export interface Layout extends LayoutInput {
  id: string;
  updated_at: string;
}

export const BUILTIN_LAYOUT: CardLayout = {
  id: null,
  name: 'Standard',
  blocks: BUILTIN_BLOCKS,
  heading: '',
  footer_note: '',
  signatures: DEFAULT_SIGNATURES,
};

export const LAYOUT_ERRORS: Record<string, string> = {
  default_layout: 'A school always has a default layout. Make another layout the default instead.',
  too_many_layouts: 'A school can have up to 20 report card layouts.',
  too_many_remarks: 'The remarks bank holds up to 300 remarks.',
  name_taken: 'Another layout has this name.',
  not_published: 'Only a published report card can be acknowledged.',
};

export function toLayoutInput(l: Layout | null): LayoutInput {
  return l
    ? {
        name: l.name,
        is_default: l.is_default,
        blocks: [...l.blocks],
        heading: l.heading,
        footer_note: l.footer_note,
        signatures: [...l.signatures],
        class_level_ids: [...l.class_level_ids],
      }
    : {
        name: '',
        is_default: false,
        blocks: [...BUILTIN_BLOCKS],
        heading: '',
        footer_note: '',
        signatures: [...DEFAULT_SIGNATURES],
        class_level_ids: [],
      };
}

/** Field errors, as the server checks them. */
export function layoutErrors(f: LayoutInput): Partial<Record<keyof LayoutInput, string>> {
  const e: Partial<Record<keyof LayoutInput, string>> = {};
  const name = f.name.trim();
  if (!name || name.length > 60) e.name = 'Enter a name of up to 60 characters.';
  if (!f.blocks.length) e.blocks = 'Choose at least one block to print.';
  else if (!f.blocks.includes('marks') && !f.blocks.includes('summary'))
    e.blocks = 'Print the marks table or the summary, or the card has no result on it.';
  if (f.heading.trim().length > 80) e.heading = 'Keep the heading under 80 characters.';
  if (f.footer_note.trim().length > 300)
    e.footer_note = 'Keep the footer note under 300 characters.';
  const sigs = f.signatures.map((s) => s.trim()).filter(Boolean);
  if (sigs.length > 4) e.signatures = 'Print up to 4 signatures.';
  else if (sigs.some((s) => s.length > 40))
    e.signatures = 'Keep each signature label under 40 characters.';
  return e;
}

/** The payload: trimmed, blank signature labels dropped. */
export function layoutPayload(f: LayoutInput): LayoutInput {
  return {
    ...f,
    name: f.name.trim(),
    heading: f.heading.trim(),
    footer_note: f.footer_note.trim(),
    signatures: f.signatures.map((s) => s.trim()).filter(Boolean),
  };
}

/** Turns a block on (added at its natural place among the sections) or off. */
export function toggleBlock(blocks: CardBlock[], b: CardBlock): CardBlock[] {
  if (blocks.includes(b)) return blocks.filter((x) => x !== b);
  if (SUMMARY_CELLS.includes(b)) return [...blocks, b];
  // Insert before the first enabled section that comes after it in the built-in order.
  const order = SECTION_BLOCKS;
  const at = blocks.findIndex((x) => order.includes(x) && order.indexOf(x) > order.indexOf(b));
  return at < 0 ? [...blocks, b] : [...blocks.slice(0, at), b, ...blocks.slice(at)];
}

/** Moves a section block up (-1) or down (+1) among the enabled sections. */
export function moveBlock(blocks: CardBlock[], b: CardBlock, dir: -1 | 1): CardBlock[] {
  const sections = blocks.filter((x) => SECTION_BLOCKS.includes(x));
  const i = sections.indexOf(b);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sections.length) return blocks;
  [sections[i], sections[j]] = [sections[j]!, sections[i]!];
  return [...sections, ...blocks.filter((x) => SUMMARY_CELLS.includes(x))];
}

/** The sections a layout prints, in order. */
export function sectionsOf(blocks: CardBlock[]): CardBlock[] {
  return blocks.filter((b) => SECTION_BLOCKS.includes(b));
}

/** A short description of a layout for its card in the list. */
export function layoutSummary(l: Pick<CardLayout, 'blocks'>): string {
  return sectionsOf(l.blocks)
    .map((b) => BLOCK[b].label)
    .join(' · ');
}

// ── Remarks bank ──

export type RemarkKind = 'teacher' | 'principal' | 'both';
export const REMARK_KIND: Record<RemarkKind, string> = {
  both: 'Teacher and principal',
  teacher: 'Class teacher',
  principal: 'Principal',
};

export interface BankRemarkInput {
  body: string;
  kind: RemarkKind;
  min_percent: number;
  max_percent: number;
}

export interface BankRemark extends BankRemarkInput {
  id: string;
}

export function bankErrors(f: BankRemarkInput): Partial<Record<keyof BankRemarkInput, string>> {
  const e: Partial<Record<keyof BankRemarkInput, string>> = {};
  const body = f.body.trim();
  if (!body || body.length > 300) e.body = 'Write a remark of up to 300 characters.';
  const ok = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100;
  if (!ok(f.min_percent)) e.min_percent = 'Enter a percentage from 0 to 100.';
  if (!ok(f.max_percent)) e.max_percent = 'Enter a percentage from 0 to 100.';
  else if (ok(f.min_percent) && f.min_percent > f.max_percent)
    e.max_percent = 'The upper bound must be at least the lower bound.';
  return e;
}

/** Bank remarks for a percentage and remark kind; bounds are inclusive. */
export function suggestRemarks(
  bank: BankRemark[],
  pct: number,
  kind: 'teacher' | 'principal',
): BankRemark[] {
  return bank.filter(
    (b) => (b.kind === 'both' || b.kind === kind) && pct >= b.min_percent && pct <= b.max_percent,
  );
}

/** "90–100%" */
export function bandLabel(b: Pick<BankRemarkInput, 'min_percent' | 'max_percent'>): string {
  return `${b.min_percent}–${b.max_percent}%`;
}

// ── Bulk remarks ──

export interface RemarkDraft {
  result_id: string;
  teacher_remarks: string;
  principal_remarks: string;
}

export interface BulkRemarkRow {
  result_id: string;
  teacher_remarks?: string;
  principal_remarks?: string;
}

export function remarkDrafts(rs: StudentResult[]): RemarkDraft[] {
  return rs.map((r) => ({
    result_id: r.id,
    teacher_remarks: r.teacher_remarks,
    principal_remarks: r.principal_remarks,
  }));
}

/** Only the rows and fields that changed (trimmed); the server leaves the rest as they are. */
export function bulkPayload(drafts: RemarkDraft[], rs: StudentResult[]): BulkRemarkRow[] {
  const by = new Map(rs.map((r) => [r.id, r]));
  const out: BulkRemarkRow[] = [];
  for (const d of drafts) {
    const r = by.get(d.result_id);
    if (!r) continue;
    const row: BulkRemarkRow = { result_id: d.result_id };
    if (d.teacher_remarks.trim() !== r.teacher_remarks)
      row.teacher_remarks = d.teacher_remarks.trim();
    if (d.principal_remarks.trim() !== r.principal_remarks)
      row.principal_remarks = d.principal_remarks.trim();
    if ('teacher_remarks' in row || 'principal_remarks' in row) out.push(row);
  }
  return out;
}

/** Remarks over 500 characters, by result id. */
export function remarkTooLong(drafts: RemarkDraft[]): Set<string> {
  return new Set(
    drafts
      .filter(
        (d) => d.teacher_remarks.trim().length > 500 || d.principal_remarks.trim().length > 500,
      )
      .map((d) => d.result_id),
  );
}

// ── Acknowledgement ──

export interface Ack {
  acknowledged_at: string;
  comment: string;
}

/** "12 of 30 parents have acknowledged" */
export function ackLine(acknowledged: number, published: number): string {
  if (!published) return '';
  if (acknowledged >= published) return 'Every family has acknowledged the report card.';
  return `${acknowledged} of ${published} ${published === 1 ? 'family has' : 'families have'} acknowledged the report card.`;
}
