"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { RecentExport } from "../types";
import { RecentExportRow } from "./RecentExportRow";

/** Shown before "Show all", so the report list stays near the top on a phone. */
const COLLAPSED = 3;

/** The user's own latest exports (GET /reports/jobs), kept across reloads. */
export function RecentExports({ exports }: { exports: RecentExport[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!exports.length) return null;
  const visible = expanded ? exports : exports.slice(0, COLLAPSED);
  const hidden = exports.length - COLLAPSED;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent exports</CardTitle>
        <CardDescription>Your latest exports. Download links are refreshed each time you open this page.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col divide-y divide-border">
          {visible.map((item) => (
            <RecentExportRow key={item.jobId} item={item} />
          ))}
        </ul>
        {hidden > 0 && (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => setExpanded((open) => !open)}>
            {expanded ? "Show fewer" : `Show all (${hidden} more)`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
