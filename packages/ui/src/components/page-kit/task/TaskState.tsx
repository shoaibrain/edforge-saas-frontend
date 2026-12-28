/**
 * The states a task draws in place of its body (design 2.0.2 A.mount, mode task):
 * a load that failed is a card that names what didn't load, says nothing entered
 * was lost, and offers Try again; a refused task is the lock on the page's own
 * ground, who sets it, and one way back. Never a 403 code or a warning page.
 */
import type { ReactNode } from "react";
import { ChevronLeft, CircleAlert, Lock, RefreshCw } from "lucide-react";
import { appLinkClick } from "@edforge/config/school-context-channel";
import type { AppPath } from "@edforge/config/back";
import { cn } from "../../../utils";
import { Button } from "../../Button";
import { StateCircle } from "../../states/EmptyState";

export interface TaskLoadErrorProps {
  /** What didn't load, as a sentence ("Who is free this period couldn't load"). */
  title: ReactNode;
  onRetry: () => void;
  retryLabel?: ReactNode;
  className?: string;
}

export function TaskLoadError({ title, onRetry, retryLabel = "Try again", className }: TaskLoadErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex max-w-160 items-start gap-3.5 rounded-2xl bg-[rgb(var(--background-secondary))] p-5 shadow-[var(--shadow-raised)]",
        className,
      )}
    >
      <span className="grid size-8 flex-none place-items-center rounded-lg bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]">
        <CircleAlert aria-hidden="true" className="size-4.5 stroke-[1.75]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div role="heading" aria-level={2} className="text-base leading-6 font-semibold text-[rgb(var(--text-primary))]">
          {title}
        </div>
        <div className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again.
        </div>
        <div className="mt-1 flex gap-2">
          <Button variant="gray" onClick={onRetry}>
            <RefreshCw aria-hidden="true" className="stroke-[1.75]" />
            {retryLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export interface TaskNoAccessProps {
  /** Who may do this task, as a sentence ("Covers are set by the school's leaders"). */
  title: ReactNode;
  /** Who to ask. */
  who: ReactNode;
  back?: { label?: ReactNode; href?: AppPath };
  className?: string;
}

export function TaskNoAccess({ title, who, back, className }: TaskNoAccessProps) {
  const href = back?.href ?? "/home";
  const follow = appLinkClick(href);
  return (
    <section className={cn("flex flex-col items-center gap-2.5 px-6 pt-18 pb-12 text-center [&_.ef-state-circle_svg]:size-10! [&_.ef-state-circle_svg]:stroke-[1.5]!", className)}>
      <StateCircle>
        <Lock aria-hidden="true" />
      </StateCircle>
      <div role="heading" aria-level={2} className="title-2 tracking-normal text-[rgb(var(--text-primary))]">
        {title}
      </div>
      <p className="m-0 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{who}</p>
      <a href={href} onClick={follow} className="ef-btn plain">
        <ChevronLeft aria-hidden="true" className="size-4.5!" />
        {back?.label ?? "Back to Today"}
      </a>
    </section>
  );
}
