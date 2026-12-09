"use client";

import { Checkbox } from "@/components/ui/Checkbox";
import { ACTION_LABELS, MATRIX_ACTIONS, type MatrixRow } from "../permission-matrix";
import type { PermissionSelection } from "../use-permission-selection";

interface PermissionGridProps {
  rows: MatrixRow[];
  selection: PermissionSelection;
  readOnly: boolean;
}

export function PermissionGrid({ rows, selection, readOnly }: PermissionGridProps) {
  return (
    <div className="max-h-[50vh] min-w-0 max-w-full overflow-auto rounded-card border border-border bg-surface">
      <table className="w-full border-separate border-spacing-0 text-label">
        <thead className="sticky top-0 z-20">
          <tr>
            <th scope="col" className="sticky left-0 z-10 min-w-40 border-b border-r border-border bg-surface-muted px-3 py-2 text-left text-micro font-medium text-fg-muted sm:min-w-52">
              Module
            </th>
            {MATRIX_ACTIONS.map((action) => (
              <th key={action} scope="col" className="min-w-16 border-b border-border bg-surface-muted px-2 py-2 text-center font-medium text-fg-muted">
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-micro">{ACTION_LABELS[action]}</span>
                  <Checkbox
                    aria-label={`Toggle ${ACTION_LABELS[action]} for all modules`}
                    checked={selection.columnState(action)}
                    onCheckedChange={(checked) => selection.toggleColumn(action, checked === true)}
                    disabled={readOnly}
                  />
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.module} className="group [&:last-child>*]:border-b-0">
              <th scope="row" className="sticky left-0 z-[1] border-b border-r border-border bg-surface px-3 py-2 text-left font-normal group-hover:bg-surface-muted">
                <label className="flex min-h-7 items-center gap-2 text-fg">
                  <Checkbox
                    aria-label={`Toggle all ${row.label} permissions`}
                    checked={selection.rowState(row)}
                    onCheckedChange={(checked) => selection.toggleRow(row, checked === true)}
                    disabled={readOnly}
                  />
                  {row.label}
                </label>
              </th>
              {MATRIX_ACTIONS.map((action) => {
                const permission = row.cells[action];
                return (
                  <td key={action} className="border-b border-border px-2 py-2 text-center group-hover:bg-surface-muted">
                    {permission && (
                      <Checkbox
                        className="mx-auto"
                        aria-label={permission.description}
                        title={permission.description}
                        checked={selection.selected.has(permission.key)}
                        onCheckedChange={(checked) => selection.toggle(permission.key, checked === true)}
                        disabled={readOnly}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
