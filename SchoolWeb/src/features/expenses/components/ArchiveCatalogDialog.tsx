"use client";

import { ConfirmDialog } from "@/components/shared/ConfirmDialog";

interface ArchiveCatalogDialogProps {
  /** The vendor or category being archived; null keeps the dialog closed. */
  item: { name: string } | null;
  noun: string;
  loading: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Soft delete: the entry disappears from pickers, but bills that use it keep it. */
export function ArchiveCatalogDialog({ item, noun, loading, onConfirm, onClose }: ArchiveCatalogDialogProps) {
  return (
    <ConfirmDialog
      open={!!item}
      onOpenChange={(open) => !open && onClose()}
      title={`Archive ${item?.name ?? noun}?`}
      description={`The ${noun} is hidden when adding new records. Records that already use it keep it, and you can restore it from the archived list.`}
      confirmLabel="Archive"
      tone="danger"
      loading={loading}
      onConfirm={onConfirm}
    />
  );
}
