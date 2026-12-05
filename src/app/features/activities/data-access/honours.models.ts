import type { BadgeTone } from '../../../shared/ui/badge/badge';

/** Achievements and house points (M15, 4.10b, D069). */
export type AchievementCategory =
  'academic' | 'sports' | 'arts' | 'leadership' | 'community' | 'other';
export type AchievementLevel =
  'school' | 'inter_school' | 'district' | 'provincial' | 'national' | 'international';

export const CATEGORIES: [AchievementCategory, string][] = [
  ['academic', 'Academic'],
  ['sports', 'Sports'],
  ['arts', 'Arts'],
  ['leadership', 'Leadership'],
  ['community', 'Community'],
  ['other', 'Other'],
];
export const LEVELS: [AchievementLevel, string][] = [
  ['school', 'School'],
  ['inter_school', 'Inter-school'],
  ['district', 'District'],
  ['provincial', 'Provincial'],
  ['national', 'National'],
  ['international', 'International'],
];

export const categoryLabel = (c: string) => CATEGORIES.find((x) => x[0] === c)?.[1] ?? c;
export const levelLabel = (l: string) => LEVELS.find((x) => x[0] === l)?.[1] ?? l;
export const levelTone = (l: string): BadgeTone =>
  l === 'national' || l === 'international' ? 'success' : l === 'school' ? 'neutral' : 'info';

export interface AchievementInput {
  student_id: string;
  academic_year_id: string;
  title: string;
  category: AchievementCategory;
  level: AchievementLevel;
  position?: string;
  achieved_on: string;
  event_id?: string;
  description?: string;
  show_on_report: boolean;
}

export interface Achievement extends Omit<
  AchievementInput,
  'position' | 'description' | 'event_id'
> {
  id: string;
  student_name: string;
  admission_no: string;
  year_name: string;
  position: string;
  event_id: string | null;
  event_title: string;
  description: string;
  created_at: string;
}

export interface AchievementFilter {
  q?: string;
  level?: string;
  category?: string;
  student_id?: string;
  event_id?: string;
}

export interface HouseStanding {
  house_id: string;
  name: string;
  color: string;
  points: number;
  students: number;
  rank: number;
}

export interface HousePoints {
  id: string;
  house_id: string;
  house_name: string;
  color: string;
  points: number;
  reason: string;
  awarded_on: string;
  student_id: string | null;
  student_name: string;
  event_id: string | null;
  event_title: string;
  awarded_by_name: string;
  can_remove: boolean;
  created_at: string;
}

export interface AwardInput {
  academic_year_id: string;
  house_id: string;
  points: number;
  reason: string;
  awarded_on?: string;
  student_id?: string;
}

/** House colours are free text; known names map to token swatches, the rest are neutral. */
const SWATCH: Record<string, string> = {
  red: 'bg-danger',
  blue: 'bg-info',
  green: 'bg-success',
  yellow: 'bg-warning',
  gold: 'bg-warning',
  orange: 'bg-warning',
  purple: 'bg-primary-600',
};
export const houseSwatch = (color: string) => SWATCH[color?.toLowerCase()] ?? 'bg-fg-subtle';
