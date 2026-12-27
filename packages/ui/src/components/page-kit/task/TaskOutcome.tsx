/**
 * After the commit (rubric 8): an honest outcome and the next step. On a phone
 * it is centred; from 768px it sits at the leading edge with where things went
 * beside it, in the Task layout's columns.
 */
import type { ComponentType, ReactNode } from "react";
import { cn } from "../../../utils";
import { TaskAction } from "./TaskAction";
import { useBreakpoint } from "../../../hooks/useBreakpoint";
import { useMediaQuery } from "../../../hooks/useMediaQuery";

const TOUCH = "(hover: none) and (pointer: coarse)";

export interface TaskOutcomeAction {
  label: string;
  icon?: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  onPress: () => void;
  /** On a grey fill, where the drawing sets the second step apart. */
  gray?: boolean;
  /** The one filled next step. On a phone and a tablet it rides in the task foot (TaskCommit finished), so it is left out here. */
  filled?: boolean;
}

export interface TaskOutcomeProps {
  /** A face or a mark above the title. */
  lead?: ReactNode;
  title: ReactNode;
  /** What happened, in numbers, and what needs a hand. */
  detail: ReactNode;
  /** The next steps: one filled at most, the rest plain. */
  actions?: readonly TaskOutcomeAction[];
  /** Where they went, beside the outcome from 768px. */
  side?: ReactNode;
  /** The side is the larger column: a paper shown front and back beside each other. */
  wideSide?: boolean;
  /** What it set up, under the next steps. */
  children?: ReactNode;
}

export function TaskOutcome({
  lead,
  title,
  detail,
  actions,
  side,
  wideSide,
  children,
}: TaskOutcomeProps) {
  const bp = useBreakpoint();
  const touch = useMediaQuery(TOUCH);
  const inFoot = bp === "phone" || bp === "tablet" || touch;
  const shown = (actions ?? []).filter((a) => !(a.filled && inFoot));
  const done = (
    <div
      data-task-outcome=""
      className={cn(
        "mx-auto my-6 max-w-140 text-center",
        side && "md:m-0 md:text-left",
      )}
    >
      {lead && (
        <div className={cn("mb-4 flex justify-center", side && "md:justify-start")}>{lead}</div>
      )}
      <h2 className="m-0 font-display text-2xl leading-7.5 font-[650] [font-variation-settings:'wdth'_88] text-[rgb(var(--text-primary))]">
        {title}
      </h2>
      <p className="mt-2 mb-4.5 text-phone-subhead text-[rgb(var(--text-secondary))]">
        {detail}
      </p>
      {shown.length ? (
        <div
          className={cn(
            "flex flex-wrap justify-center gap-2",
            side && "md:justify-start",
          )}
        >
          {shown.map((a) => (
            <TaskAction
              key={a.label}
              label={a.label}
              icon={a.icon}
              filled={a.filled}
              gray={a.gray}
              onPress={a.onPress}
            />
          ))}
        </div>
      ) : null}
      {children}
    </div>
  );
  if (!side) return done;
  return (
    <div
      className={cn(
        "md:grid md:items-start md:gap-6",
        wideSide
          ? "md:mt-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
          : "md:mt-6 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]",
      )}
    >
      <div className="min-w-0">{done}</div>
      <div className="hidden min-w-0 md:block">{side}</div>
    </div>
  );
}
