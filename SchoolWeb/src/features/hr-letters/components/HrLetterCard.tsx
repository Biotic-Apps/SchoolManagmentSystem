"use client";

import { Download, FileText } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { Button } from "@/components/ui/Button";
import { formatDateTime } from "@/lib/format";
import { hrLetterTypeLabel } from "../options";
import type { HrLetter } from "../types";

interface HrLetterCardProps {
  letter: HrLetter;
}

export function HrLetterCard({ letter }: HrLetterCardProps) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-border bg-surface p-4">
      <IconTile icon={FileText} tone="neutral" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body font-medium text-fg">{letter.subject}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-fg-muted">
          <span>{hrLetterTypeLabel(letter.type)}</span>
          <span>{formatDateTime(letter.issuedAt)}</span>
        </div>
      </div>
      {letter.fileUrl && (
        <Button size="sm" variant="secondary" asChild>
          <a href={letter.fileUrl} target="_blank" rel="noopener noreferrer">
            <Download />
            PDF
          </a>
        </Button>
      )}
    </div>
  );
}
