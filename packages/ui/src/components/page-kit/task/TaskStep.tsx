/**
 * One step of a task (StepperForm): its number, or a check once it is answered,
 * the step's name and its current answer on the right, so a finished step
 * reads as one line.
 */
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "../../../utils";
import { Skeleton } from "../../Skeleton";

export interface TaskStepProps {
  /** Ties the heading to the section. */
  id: string;
  n: number;
  title: ReactNode;
  /** The step's answer, right-aligned beside its name. */
  value?: ReactNode;
  /** Answered: the number becomes a check in tint. */
  done?: boolean;
  children?: ReactNode;
  className?: string;
}

export function TaskStep({
  id,
  n,
  title,
  value,
  done,
  children,
  className,
}: TaskStepProps) {
  return (
    <section
      aria-labelledby={id}
      data-task-step={n}
      className={cn(
        "mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 md:px-5 md:py-4.5",
        className,
      )}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "grid h-6.5 w-6.5 flex-none place-items-center rounded-full text-phone-footnote font-bold",
            done
              ? "bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]"
              : "bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]",
          )}
        >
          {done ? <Check className="h-3.75 w-3.75" strokeWidth={2.6} /> : n}
        </span>
        <h3
          id={id}
          className="m-0 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]"
        >
          {title}
        </h3>
        {value ? (
          <span className="ml-auto text-right text-sm text-[rgb(var(--text-secondary))] tabular-nums">
            {value}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** A step while the task loads: the step's card with a title bar and two lines, in its final place (M-14). */
export function TaskStepSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 md:px-5 md:py-4.5",
        className,
      )}
    >
      <Skeleton className="h-4 w-46" />
      <Skeleton className="mt-3.5 h-3" style={{ width: "80%" }} />
      <Skeleton className="mt-2 h-3" style={{ width: "60%" }} />
    </div>
  );
}
