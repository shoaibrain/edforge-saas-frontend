/**
 * The Task layout (rulebook 5.4): the steps on the leading side and what they
 * make on the trailing side. From 768px the two sit side by side, the form 7
 * columns and the side 5 with a 24px gap, as Bill students draws them on iPad
 * and desktop; on a phone the side follows the steps.
 */
import type { ReactNode } from "react";
import { cn } from "../../../utils";

export interface TaskLayoutProps {
  /** The steps, in the order people think. */
  children: ReactNode;
  /** The paper or result beside the form, then the checks. Omitted on a phone when the page shows it after the steps. */
  side?: ReactNode;
  className?: string;
}

export function TaskLayout({ children, side, className }: TaskLayoutProps) {
  return (
    <div
      data-task-layout=""
      className={cn(
        "md:grid md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start md:gap-6",
        className,
      )}
    >
      <div data-task-form="" className="min-w-0">
        {children}
      </div>
      {side ? (
        <div data-task-side="" className="min-w-0 space-y-4">
          {side}
        </div>
      ) : null}
    </div>
  );
}
