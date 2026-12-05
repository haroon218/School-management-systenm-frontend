import { formatDate } from '../../../shared/ui/date-picker/date-utils';
import type { LeaveRequest } from './leave.models';

/** "Mar 2, 2027" or "Mar 2, 2027 – Mar 6, 2027", with "(half day)". */
export function leaveDates(r: Pick<LeaveRequest, 'from_date' | 'to_date' | 'half_day'>): string {
  const range =
    r.from_date === r.to_date
      ? formatDate(r.from_date)
      : `${formatDate(r.from_date)} – ${formatDate(r.to_date)}`;
  return r.half_day ? `${range} (half day)` : range;
}
