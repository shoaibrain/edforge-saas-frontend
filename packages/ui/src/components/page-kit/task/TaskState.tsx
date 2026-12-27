/**
 * The states a task draws in place of its body (design 2.0.2 A.mount, mode task):
 * a load that failed is the state card that names what didn't load and says
 * nothing entered was lost; a refused task is the lock, who sets it, and one way
 * back, on a card on a computer and on the page's own ground on touch. Try again
 * is filled: in the card, or on touch in the task's foot (`inFoot`). Never a 403
 * code or a warning page.
 */
import type { ReactNode } from "react";
import { ChevronLeft, Lock, RefreshCw, WifiOff } from "lucide-react";
import { appLinkClick } from "@edforge/config/school-context-channel";
import { cn } from "../../../utils";
import { Button } from "../../Button";
import { EmptyState, StateCircle } from "../../states/EmptyState";

export interface TaskLoadErrorProps {
  /** What didn't load, as a sentence ("Who is free this period couldn't load"). */
  title: ReactNode;
  onRetry: () => void;
  retryLabel?: ReactNode;
  /** The page's foot holds Try again on touch, so the card leaves it out there. */
  inFoot?: boolean;
  className?: string;
}

export function TaskLoadError({ title, onRetry, retryLabel = "Try again", inFoot, className }: TaskLoadErrorProps) {
  return (
    <EmptyState
      role="alert"
      className={className}
      icon={<WifiOff />}
      title={title}
      description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again."
      action={
        <Button onClick={onRetry} className={cn(inFoot && "touch:hidden")}>
          <RefreshCw aria-hidden="true" className="stroke-[1.75]" />
          {retryLabel}
        </Button>
      }
    />
  );
}

export interface TaskNoAccessProps {
  /** Who may do this task, as a sentence ("Covers are set by the school's leaders"). */
  title: ReactNode;
  /** Who to ask. */
  who: ReactNode;
  back?: { label?: ReactNode; href?: string };
  className?: string;
}

export function TaskNoAccess({ title, who, back, className }: TaskNoAccessProps) {
  const href = back?.href ?? "/home";
  const follow = appLinkClick(href);
  return (
    <section className={cn("flex flex-col items-center gap-2.5 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-6 pt-18 pb-12 text-center touch:bg-transparent [&_.ef-state-circle_svg]:size-10! [&_.ef-state-circle_svg]:stroke-[1.5]!", className)}>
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
