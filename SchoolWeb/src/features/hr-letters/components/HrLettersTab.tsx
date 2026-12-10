"use client";

import { FileText, Plus, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useSession } from "@/features/auth/session-context";
import { useStaffHrLetters, useHrLetterTemplates } from "../api";
import { GenerateLetterDialog } from "./GenerateLetterDialog";
import { HrLetterCard } from "./HrLetterCard";
import { TemplatesDialog } from "./TemplatesDialog";

interface HrLettersTabProps {
  staffId: string;
  canGenerate: boolean;
}

export function HrLettersTab({ staffId, canGenerate }: HrLettersTabProps) {
  const { session } = useSession();
  const [showDialog, setShowDialog] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  // Derive schoolId from the active assignment.
  const schoolId = useMemo(() => {
    for (const a of session?.assignments ?? []) {
      if (a.role === session?.activeRole && a.schoolId) return a.schoolId;
    }
    return null;
  }, [session]);

  const lettersQuery = useStaffHrLetters(staffId);
  const templatesQuery = useHrLetterTemplates({ schoolId, status: "ACTIVE" }, !!schoolId);
  const letters = lettersQuery.data ?? [];
  const templates = templatesQuery.data?.data ?? [];

  if (lettersQuery.isLoading) return <Skeleton className="h-32 w-full" />;
  if (lettersQuery.error) return <ErrorState error={lettersQuery.error} onRetry={() => lettersQuery.refetch()} />;

  const handleSaved = () => {
    setShowDialog(false);
  };

  const noTemplates = !templatesQuery.isLoading && templates.length === 0;

  // Without a template there is nothing to generate from: the button opens the template screen instead.
  const actions = canGenerate && (
    <div className="flex flex-wrap gap-2">
      {schoolId && (
        <Button variant="secondary" onClick={() => setShowTemplates(true)}>
          <Settings2 className="h-4 w-4" />
          {noTemplates ? "Create a template" : "Templates"}
        </Button>
      )}
      {templates.length > 0 && (
        <Button onClick={() => setShowDialog(true)}>
          <Plus className="h-4 w-4" />
          Generate letter
        </Button>
      )}
    </div>
  );

  const dialogs = (
    <>
      {showDialog && (
        <GenerateLetterDialog
          staffId={staffId}
          templates={templates}
          onClose={() => setShowDialog(false)}
          onSaved={handleSaved}
        />
      )}
      {showTemplates && schoolId && <TemplatesDialog schoolId={schoolId} onClose={() => setShowTemplates(false)} />}
    </>
  );

  if (letters.length === 0) {
    return (
      <>
        <EmptyState
          icon={FileText}
          title="No HR letters yet"
          description={
            !canGenerate
              ? "No HR letters have been issued yet."
              : noTemplates
                ? "Create a letter template first (experience, salary or relieving), then generate letters from it."
                : "Generate experience, salary or relieving letters for this staff member."
          }
          action={actions}
        />
        {dialogs}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-body font-medium text-fg">HR Letters ({letters.length})</h3>
        {actions}
      </div>
      <div className="flex flex-col gap-3">
        {letters.map((letter) => (
          <HrLetterCard key={letter.id} letter={letter} />
        ))}
      </div>
      {dialogs}
    </div>
  );
}
