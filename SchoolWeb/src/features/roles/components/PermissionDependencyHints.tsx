"use client";

import { Info } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/Button";
import { missingBasics, missingDependencies } from "../permission-matrix";
import type { Permission } from "../types";
import type { PermissionSelection } from "../use-permission-selection";

interface PermissionDependencyHintsProps {
  catalogue: Permission[];
  selection: PermissionSelection;
}

/** Lists permissions the chosen ones rely on but that are not selected, with a one-click fix. */
export function PermissionDependencyHints({ catalogue, selection }: PermissionDependencyHintsProps) {
  const gaps = useMemo(() => missingDependencies(catalogue, selection.selected), [catalogue, selection.selected]);
  const basics = useMemo(() => missingBasics(catalogue, selection.selected), [catalogue, selection.selected]);
  if (gaps.length === 0 && basics.length === 0) return null;
  const allMissing = [
    ...new Set([
      ...basics.map((permission) => permission.key),
      ...gaps.flatMap((gap) => gap.missing.map((permission) => permission.key)),
    ]),
  ];

  return (
    <div role="note" className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3 text-caption">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 font-medium text-fg">
          <Info className="size-4" />
          Some permissions need others to work
        </span>
        <Button type="button" variant="secondary" size="sm" onClick={() => selection.add(allMissing)}>
          Add all {allMissing.length}
        </Button>
      </div>
      <ul className="flex flex-col gap-1 text-fg-muted">
        {basics.length > 0 && (
          <li>
            Every user needs <span className="text-fg">{basics.map((dep) => dep.description).join(", ")}</span> — without
            them the user sees no menu and cannot change their own password or 2-step sign-in.
          </li>
        )}
        {gaps.map(({ permission, missing }) => (
          <li key={permission.key}>
            <span className="text-fg">{permission.description}</span> also needs{" "}
            {missing.map((dep) => dep.description).join(", ")}
            {permission.requiresReason && <> — {permission.requiresReason}.</>}
          </li>
        ))}
      </ul>
    </div>
  );
}
