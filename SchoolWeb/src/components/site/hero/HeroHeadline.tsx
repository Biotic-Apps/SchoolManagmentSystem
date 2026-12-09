"use client";

import { RotatingWord } from "./RotatingWord";

type HeroHeadlineProps = {
  /** The whole sentence, read by screen readers and search engines. */
  label: string;
  lead: string;
  rotating: readonly string[];
  className?: string;
};

/**
 * The hero h1: a static first line, then a second line that keeps cycling
 * through what the school runs.
 *
 * Both lines are in the server HTML and visible from the first paint. They
 * used to rise in word by word, which meant shipping them hidden until the
 * animation code had loaded: 3 to 6 s of an empty hero on a phone (audit W2).
 * The cycling second line still carries the motion.
 *
 * The visual version is hidden from assistive tech, because a sentence that
 * changes every two seconds is noise when read aloud. The full sentence is
 * given once, as text, in its place.
 */
export function HeroHeadline({ label, lead, rotating, className }: HeroHeadlineProps) {
  return (
    <h1 className={className}>
      <span className="sr-only">{label}</span>
      <span aria-hidden className="block">
        <span className="block">{lead}</span>
        <span className="block">
          <RotatingWord words={rotating} delay={1.2} />
        </span>
      </span>
    </h1>
  );
}
