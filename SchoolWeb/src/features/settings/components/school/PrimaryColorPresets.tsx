"use client";

import { Check } from "lucide-react";
import { focusRing } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { DEFAULT_PRIMARY } from "@/features/branding/contrast";
import { PRIMARY_COLOR_PRESETS } from "../../primary-color-presets";

interface PrimaryColorPresetsProps {
  value: string;
  onPick: (hex: string) => void;
}

export function PrimaryColorPresets({ value, onPick }: PrimaryColorPresetsProps) {
  const current = value.trim().toUpperCase();
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Suggested colours">
      {PRIMARY_COLOR_PRESETS.map((preset) => {
        const selected = current === preset.hex;
        return (
          <button
            key={preset.hex}
            type="button"
            title={preset.name}
            aria-label={preset.name}
            aria-pressed={selected}
            onClick={() => onPick(preset.hex)}
            // The shipped default renders with the portal's own brand token, which is what the app actually shows.
            style={{ backgroundColor: preset.hex === DEFAULT_PRIMARY ? "var(--brand-600)" : preset.hex }}
            className={cn("grid size-8 place-items-center rounded-full text-white", focusRing, selected && "ring-2 ring-fg/30 ring-offset-2")}
          >
            {selected && <Check className="size-4" />}
          </button>
        );
      })}
    </div>
  );
}
