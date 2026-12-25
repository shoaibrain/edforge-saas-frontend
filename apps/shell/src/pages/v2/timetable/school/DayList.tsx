/** A phone's day: the periods with their counts, or one teacher's own periods. */
import { Fragment, type ReactNode } from "react";
import { cn } from "@edforge/ui";
import { clock } from "../../today/model/words";
import type { DayPlan } from "./model";

export function DayList({
  plan,
  row,
}: {
  plan: DayPlan;
  row: (index: number) => {
    title: ReactNode;
    line?: ReactNode;
    warn?: boolean;
  };
}) {
  return (
    <ul className="m-0 list-none divide-y-[0.5px] divide-separator overflow-hidden rounded-2xl bg-background-secondary p-0">
      {plan.periods.map((p, i) => {
        const { title, line, warn } = row(i);
        return (
          <Fragment key={p.id}>
            <li className="flex min-h-15 items-center gap-3 px-4 py-2">
              <span className="w-16 flex-none text-subhead font-semibold tabular-nums">
                {p.start && clock(p.start).replace(/ [AP]M$/, "")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-body font-semibold leading-5.5">
                  {title}
                </span>
                {line && (
                  <span
                    className={cn(
                      "block text-footnote",
                      warn ? "text-state-warning-fg" : "text-text-secondary",
                    )}
                  >
                    {line}
                  </span>
                )}
              </span>
            </li>
            {plan.lunch?.after === i && (
              <li className="flex min-h-10 items-center px-4 text-footnote text-text-tertiary">
                Lunch, {clock(plan.lunch.start)} to {clock(plan.lunch.end)}
              </li>
            )}
          </Fragment>
        );
      })}
    </ul>
  );
}
