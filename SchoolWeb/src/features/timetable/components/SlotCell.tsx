import type { CellValue } from "../grid";
import { SUBJECT_CHIP, subjectAccent } from "../subject-accent";

/** Section-grid cell: subject / teacher / room, or an empty hint. */
export function SlotCell({ cell, emptyLabel }: { cell: CellValue | undefined; emptyLabel?: string }) {
  if (!cell) return <span className="text-caption text-fg-subtle">{emptyLabel ?? ""}</span>;
  return (
    <span className={SUBJECT_CHIP} style={subjectAccent(cell.subject.id)}>
      <span className="truncate font-medium text-fg">{cell.subject.name}</span>
      <span className="truncate text-caption text-fg-muted">{cell.staff.name}</span>
      {cell.room && <span className="truncate text-caption text-fg-muted">{cell.room.name}</span>}
    </span>
  );
}
