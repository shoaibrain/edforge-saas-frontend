/**
 * The paper beside a task (patterns: The paper): what one person receives, at
 * true proportions, with a switch between its forms (the invoice and the
 * message) and a pager through everyone it reaches. On a phone the paper sits
 * after the steps under "Preview", drawn small with its foot faded.
 */
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn, focusRingInset } from "../../../utils";
import { useIsPhone } from "../../../hooks/useBreakpoint";

export interface TaskPreviewPager {
  /** "1 of 34 · Ethan Carter" */
  label: ReactNode;
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
}

export interface TaskPreviewProps {
  /** "What Sarah Carter receives" */
  label: ReactNode;
  /** The switch between the paper's forms, when it has more than one. */
  views?: ReactNode;
  pager?: TaskPreviewPager;
  /** The paper itself. */
  children: ReactNode;
}

const CIRCLE = cn(
  'relative z-[1] grid h-9 w-9 flex-none place-items-center rounded-full border-0 bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] after:absolute after:-inset-1 after:content-[""]',
  focusRingInset,
);

export function TaskPreview({
  label,
  views,
  pager,
  children,
}: TaskPreviewProps) {
  const phone = useIsPhone();
  return (
    <div data-task-preview="" className="relative">
      <div className="mb-2.5 flex items-center gap-1.5">
        <span className="flex-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
          {label}
        </span>
        {views}
      </div>
      {pager ? (
        <div className="mb-2.5 flex items-center gap-1.5">
          <button
            type="button"
            className={CIRCLE}
            aria-label={pager.previousLabel}
            onClick={pager.onPrevious}
          >
            <ChevronLeft aria-hidden="true" className="h-4.5 w-4.5" />
          </button>
          <span className="flex-1 text-center text-phone-footnote font-medium text-[rgb(var(--text-secondary))] tabular-nums">
            {pager.label}
          </span>
          <button
            type="button"
            className={CIRCLE}
            aria-label={pager.nextLabel}
            onClick={pager.onNext}
          >
            <ChevronRight aria-hidden="true" className="h-4.5 w-4.5" />
          </button>
        </div>
      ) : null}
      {phone ? (
        <div
          data-task-preview-mini=""
          // guardrail-allow style/decorative-gradient: the fade says the paper goes on below the window, as Bill students draws it on a phone
          className="relative h-75 overflow-hidden rounded-[var(--radius-md)] after:absolute after:inset-x-0 after:bottom-0 after:h-15 after:bg-gradient-to-b after:from-transparent after:to-[rgb(var(--background-primary))] after:content-['']"
        >
          <div className="-ml-[14%] w-[128%] origin-top scale-[0.78]">
            {children}
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
