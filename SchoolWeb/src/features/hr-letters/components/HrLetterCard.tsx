"use client";

import { ChevronDown, Download, FileText } from "lucide-react";
import { useState } from "react";
import { IconTile } from "@/components/shared/IconTile";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { hrLetterTypeLabel } from "../options";
import type { HrLetter } from "../types";

interface HrLetterCardProps {
  letter: HrLetter;
}

export function HrLetterCard({ letter }: HrLetterCardProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <IconTile icon={FileText} tone="neutral" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="break-words text-body font-medium text-fg">{letter.subject}</p>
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
      <Button
        size="sm"
        variant="ghost"
        className="self-start"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
        {open ? "Hide letter text" : "Show letter text"}
      </Button>
      {open && (
        <p className="whitespace-pre-line break-words rounded-input bg-surface-muted p-3 text-label text-fg">{letter.body}</p>
      )}
    </div>
  );
}
