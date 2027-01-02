/**
 * One step of a task (StepperForm): its number, or a check once it is answered,
 * the step's name and its current answer on the right, so a finished step
 * reads as one line.
 */
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn, focusRing } from "../../../utils";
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
  /**
   * Admit's way of counting (StepperForm as the admit screen draws it): the number stays a number,
   * dark once current, softer once answered and grey while still to do; an answered step reads its answer on a
   * line under its name with Edit beside it.
   */
  numbered?: {
    state: "current" | "done" | "todo";
    answer?: ReactNode;
    edit?: { label: string; onPress: () => void };
    /** A step still to do opens from its head. */
    open?: () => void;
  };
  children?: ReactNode;
  className?: string;
  /**
   * The rulebook kit's step (20px all round, the head 16px above the fields,
   * an answered number a check on the soft tint). Without it the step keeps
   * Bill students' tighter one.
   */
  roomy?: boolean;
  /**
   * The kit's answered and closed step (`.step.folded`): a check, the name,
   * the answer and the way back in on one line; a phone puts the answer on a
   * line under the name. The fields are not drawn. Always the roomy step.
   */
  folded?: {
    answer: ReactNode;
    change: string;
    /** What the button is called: "Change Who is joining". */
    changeLabel: string;
    onChange: () => void;
  };
  /** The person has moved into this step (a press or focus inside it). */
  onEnter?: () => void;
}

export function TaskStep({
  id,
  n,
  title,
  value,
  done,
  numbered,
  children,
  className,
  roomy,
  folded,
  onEnter,
}: TaskStepProps) {
  if (numbered) {
    const { state, answer, edit, open } = numbered;
    const todo = state === "todo";
    return (
      <section
        aria-labelledby={id}
        aria-current={state === "current" ? "step" : undefined}
        data-task-step={n}
        data-task-step-state={state}
        className={cn(
          "mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 shadow-raised md:p-5 dark:shadow-none dark:ring-[0.5px] dark:ring-separator",
          todo && "py-3.5 md:py-3.5",
          className,
        )}
      >
        <div className={cn("flex items-center gap-3", todo ? "min-h-7" : "min-h-8")}>
          <span
            aria-hidden="true"
            className={cn(
              "grid h-7 w-7 flex-none place-items-center rounded-full text-phone-footnote font-bold tabular-nums",
              todo
                ? "bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
                : state === "done"
                  ? "bg-[rgb(var(--text-secondary))] text-[rgb(var(--background-secondary))]"
                  : "bg-[rgb(var(--text-primary))] text-[rgb(var(--background-secondary))]",
            )}
          >
            {n}
          </span>
          <h2
            id={id}
            className={cn(
              "m-0 min-w-0 flex-1 text-base leading-6 tracking-normal font-semibold",
              todo
                ? "text-[rgb(var(--text-tertiary))]"
                : "text-[rgb(var(--text-primary))]",
            )}
          >
            {todo && open ? (
              <button
                type="button"
                onClick={open}
                className={cn("block w-full text-left", focusRing)}
              >
                {title}
              </button>
            ) : (
              title
            )}
          </h2>
          {state === "done" && edit ? (
            <button
              type="button"
              onClick={edit.onPress}
              className={cn(
                "ef-press inline-flex min-h-8 items-center rounded-[var(--radius-md)] px-2 text-sm font-semibold text-[rgb(var(--tint))]",
                focusRing,
              )}
            >
              {edit.label}
            </button>
          ) : null}
        </div>
        {state === "done" && answer ? (
          <p className="mt-2 mb-0 ml-10 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            {answer}
          </p>
        ) : null}
        {state === "current" && children ? (
          <div className="mt-4 flex flex-col gap-4">{children}</div>
        ) : null}
      </section>
    );
  }
  const kit = roomy || !!folded;
  const answered = done || !!folded;
  return (
    <section
      aria-labelledby={id}
      data-task-step={n}
      onFocus={onEnter}
      onPointerDown={onEnter}
      className={cn(
        "mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]",
        folded ? "px-5 py-3.5" : kit ? "p-5" : "p-4 md:px-5 md:py-4.5",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-center",
          kit ? "gap-3" : "mb-3 gap-2.5",
          kit && !folded && "mb-4",
          folded && "flex-wrap md:flex-nowrap",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "grid flex-none place-items-center rounded-full",
            kit ? "h-7 w-7 text-sm leading-5.5 font-semibold" : "h-6.5 w-6.5 text-phone-footnote font-bold",
            answered
              ? kit
                ? "bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]"
                : "bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]"
              : "bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]",
          )}
        >
          {answered ? <Check className={kit ? "h-5 w-5" : "h-3.75 w-3.75"} strokeWidth={kit ? 1.75 : 2.6} /> : n}
        </span>
        <h3
          id={id}
          className={cn(
            "m-0 font-semibold text-[rgb(var(--text-primary))]",
            kit ? "text-phone-body leading-6" : "text-lg leading-6.5",
            folded && "min-w-0 flex-1",
          )}
        >
          {title}
        </h3>
        {folded ? (
          <>
            <span className="order-last w-full pl-10 text-sm leading-5.5 text-[rgb(var(--text-secondary))] md:order-none md:w-auto md:pl-0">
              {folded.answer}
            </span>
            <button
              type="button"
              aria-label={folded.changeLabel}
              onClick={folded.onChange}
              // Drawn 32px high on a phone, 40 elsewhere; a finger gets 44.
              className={cn(
                "ef-press relative inline-flex min-h-8 items-center rounded-[var(--radius-md)] border-0 bg-transparent px-4 text-sm leading-5.5 font-semibold text-[rgb(var(--tint))] md:min-h-10",
                "touch:after:absolute touch:after:inset-x-0 touch:after:top-1/2 touch:after:h-11 touch:after:-translate-y-1/2",
                focusRing,
              )}
            >
              {folded.change}
            </button>
          </>
        ) : value ? (
          <span className="ml-auto text-right text-sm text-[rgb(var(--text-secondary))] tabular-nums">
            {value}
          </span>
        ) : null}
      </div>
      {folded ? null : children}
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
