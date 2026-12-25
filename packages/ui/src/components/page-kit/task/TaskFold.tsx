/** What needs no decision, folded to one line that says why (StepperForm, rubric 3). */
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export function TaskFold({ children }: { children: ReactNode }) {
  return (
    <div
      data-task-fold=""
      className="flex items-start gap-2 border-t border-[rgb(var(--separator))] pt-2.5 text-phone-footnote text-[rgb(var(--text-secondary))]"
    >
      <ChevronRight aria-hidden="true" className="mt-px h-4 w-4 flex-none" />
      <span>{children}</span>
    </div>
  );
}

/** A step's quiet line under its answer: where a default came from (P-3). */
export function TaskHint({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={[
        "m-0 text-phone-footnote text-[rgb(var(--text-secondary))]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </p>
  );
}
