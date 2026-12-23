/**
 * A line inside a step: a control or mark at the lead, the thing and its quiet
 * sentence, and its figure at the trailing end in tabular numbers. Each line
 * carries a separator above it, as the step's head ends the group.
 */
import type { ReactNode } from "react";
import { cn } from "../../../utils";

export interface TaskLineProps {
  lead?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  trailing?: ReactNode;
  /** The first line of a list that starts the step's content: no separator above it. */
  flush?: boolean;
  className?: string;
}

export function TaskLine({
  lead,
  title,
  detail,
  trailing,
  flush,
  className,
}: TaskLineProps) {
  return (
    <div
      data-task-line=""
      className={cn(
        "flex items-center gap-3 py-2.5 text-phone-subhead text-[rgb(var(--text-primary))]",
        !flush && "border-t border-[rgb(var(--separator))]",
        className,
      )}
    >
      {lead}
      <span className="min-w-0 flex-1">
        {title}
        {detail ? (
          <small className="block text-phone-footnote text-[rgb(var(--text-secondary))]">
            {detail}
          </small>
        ) : null}
      </span>
      {trailing !== undefined ? (
        <span className="whitespace-nowrap text-right tabular-nums">
          {trailing}
        </span>
      ) : null}
    </div>
  );
}
