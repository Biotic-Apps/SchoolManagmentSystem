import { schoolDate } from '../../../core/common/school-time';

/** File-name safe text: "Class 5 / A" → "class-5-a". */
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** "2026-10-09" on the school clock (audit #6: the UTC date is yesterday before 05:00 PKT). */
export const today = (now = new Date()) => schoolDate(now);
