import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { RecentExport } from "../types";
import { RecentExportRow } from "./RecentExportRow";

/** The user's own latest exports (GET /reports/jobs), kept across reloads. */
export function RecentExports({ exports }: { exports: RecentExport[] }) {
  if (!exports.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent exports</CardTitle>
        <CardDescription>Your latest exports. Download links are refreshed each time you open this page.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-border">
          {exports.map((item) => (
            <RecentExportRow key={item.jobId} item={item} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
