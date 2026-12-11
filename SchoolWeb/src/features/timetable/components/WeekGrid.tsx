"use client";

import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { cellKey, type GridDay, type GridRow } from "../grid";
import { parseIsoDate, todayIso } from "../week-dates";
import type { CellInfo } from "../grid-frame";
import type { CellMark } from "../conflict-marks";
import { WeekGridCell } from "./WeekGridCell";

interface WeekGridProps {
  caption: string;
  days: GridDay[];
  rows: GridRow[];
  renderCell: (day: number, row: GridRow) => ReactNode;
  /** Makes lesson cells clickable (editor). */
  onCellClick?: (day: number, row: GridRow) => void;
  /** Per-day cell kind and time (day-specific schedules); every cell is a lesson cell without it. */
  info?: (day: number, periodIndex: number) => CellInfo;
  /** Conflicts per cell key (`day-periodIndex`). */
  marks?: Map<string, CellMark>;
}

// Arrow keys move between the editor's cell buttons.
function moveFocus(event: KeyboardEvent<HTMLTableElement>) {
  const delta = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[event.key];
  const current = (event.target as HTMLElement).closest<HTMLElement>("[data-cell]");
  if (!delta || !current) return;
  const row = Number(current.dataset.row) + delta[0];
  const col = Number(current.dataset.col) + delta[1];
  const next = event.currentTarget.querySelector<HTMLElement>(`[data-cell][data-row="${row}"][data-col="${col}"]`);
  if (next) {
    event.preventDefault();
    next.focus();
  }
}

const subscribeNever = () => () => {};
const localToday = () => todayIso();
const noToday = () => null;

/** Today's ISO date on the client; null while server rendering (the server's clock/zone may differ). */
function useToday(): string | null {
  return useSyncExternalStore(subscribeNever, localToday, noToday);
}

function isTodayColumn(day: GridDay, today: string | null): boolean {
  if (!today) return false;
  if (day.date) return day.date === today;
  return ((parseIsoDate(today).getDay() + 6) % 7) + 1 === day.day;
}

const STICKY_COL = "sticky left-0 z-[1] w-28 border-r border-border sm:w-40";

/**
 * Days as columns, periods as rows ("Period 1 · 8:00 – 8:40 AM"); break rows are shaded and span the week.
 * Neutral grid lines, today's column tinted. On narrow screens the grid scrolls inside its own box with the
 * period column pinned.
 */
export function WeekGrid({ caption, days, rows, renderCell, onCellClick, info, marks }: WeekGridProps) {
  const today = useToday();
  const todayCol = days.findIndex((day) => isTodayColumn(day, today));
  const scroller = useRef<HTMLDivElement>(null);

  // Phones show about two days: bring today's column into view next to the pinned period column.
  useEffect(() => {
    const box = scroller.current;
    const cell = box?.querySelector<HTMLElement>('th[aria-current="date"]');
    const pinned = box?.querySelector<HTMLElement>("thead th");
    if (!box || !cell || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = Math.max(0, cell.offsetLeft - (pinned?.offsetWidth ?? 0));
  }, [todayCol]);

  return (
    <div className="min-w-0 max-w-full overflow-hidden rounded-card border border-border bg-surface">
      <div ref={scroller} className="overflow-x-auto">
        <table
          className="w-full table-fixed border-collapse text-label"
          // Each day keeps a readable width (7.5rem); on narrow screens the grid scrolls inside this box instead.
          style={{ minWidth: `calc(7rem + ${days.length} * 7.5rem)` }}
          onKeyDown={onCellClick ? moveFocus : undefined}
        >
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border bg-surface-muted">
              <th scope="col" className={cn(STICKY_COL, "bg-surface-muted px-3 py-2 text-left text-micro font-medium text-fg-muted")}>
                Period
              </th>
              {days.map((day, colIndex) => {
                const isToday = colIndex === todayCol;
                return (
                  <th
                    key={day.day}
                    scope="col"
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "border-l border-border px-3 py-2 text-left font-medium",
                      isToday ? "bg-primary-50 text-on-selected" : "text-fg",
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      {day.title}
                      {isToday && <span className="text-micro font-medium text-primary">Today</span>}
                    </span>
                    {day.caption && (
                      <span className={cn("block text-caption font-normal tabular-nums", isToday ? "text-on-selected" : "text-fg-muted")}>
                        {day.caption}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={row.periodIndex} className={cn("border-b border-border last:border-b-0", row.isBreak && "bg-surface-sunken")}>
                <th
                  scope="row"
                  className={cn(STICKY_COL, row.isBreak ? "bg-surface-sunken" : "bg-surface", "px-3 py-2 text-left align-top font-medium text-fg")}
                >
                  <span className="block truncate">{row.title}</span>
                  <span className="block text-caption font-normal tabular-nums text-fg-muted sm:whitespace-nowrap">{row.time}</span>
                </th>
                {row.isBreak ? (
                  <td colSpan={days.length} className="border-l border-border py-2 text-caption text-fg-muted">
                    {/* Pinned just right of the period column, so the label stays readable while the week scrolls on phones. */}
                    <span className="sticky left-28 inline-block px-3 sm:left-40">{row.title}</span>
                  </td>
                ) : (
                  days.map((day, colIndex) => (
                    <td
                      key={day.day}
                      className={cn("border-l border-border p-1 align-top", colIndex === todayCol && "bg-primary-50/60")}
                    >
                      <WeekGridCell
                        day={day}
                        row={row}
                        position={[rowIndex, colIndex]}
                        info={info?.(day.day, row.periodIndex) ?? { kind: "lesson" }}
                        mark={marks?.get(cellKey(day.day, row.periodIndex))}
                        onClick={onCellClick}
                      >
                        {renderCell(day.day, row)}
                      </WeekGridCell>
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
