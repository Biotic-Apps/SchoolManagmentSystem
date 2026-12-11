import { invalid } from '../../../core/common/errors/errors';

export interface SectionChangeInput {
  current: { sectionId: string; startDate: Date };
  targetSectionId: string;
  effective: Date;
  /** Today in the school's time zone (UTC midnight, like `effective`). */
  today: Date;
  rollNo?: number;
}

/**
 * How a section change is written (live QA: the move overwrote the
 * enrollment, losing the old section and the effective date).
 * - MOVE: the current enrollment ends on the effective date and a new one
 *   starts that day, so the history keeps both sections.
 * - CORRECT: the row is fixed in place: a new roll number in the same
 *   section, or a move effective on the enrollment's first day (the section
 *   was simply entered wrong).
 */
export function sectionChangeMode(
  input: SectionChangeInput,
): 'MOVE' | 'CORRECT' {
  const sameSection = input.targetSectionId === input.current.sectionId;
  if (sameSection && input.rollNo === undefined)
    throw invalid('Student is already in this section');
  if (input.effective < input.current.startDate)
    throw invalid('effectiveDate is before the enrollment start');
  // Registers read who is in a section on a day: a future move would drop the
  // student from both sections until then.
  if (input.effective > input.today)
    throw invalid('effectiveDate cannot be in the future');
  if (sameSection) return 'CORRECT';
  return input.effective.getTime() === input.current.startDate.getTime()
    ? 'CORRECT'
    : 'MOVE';
}
