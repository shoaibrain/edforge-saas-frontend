/**
 * The states a task draws in place of its body (design 2.0.2 A.mount, mode task):
 * a load that failed is the state card that names what didn't load and says
 * nothing entered was lost; a refused task is the same card with the lock, who
 * sets it, and one way back. Try again is filled: in the card, or on touch in
 * the task's foot (`inFoot`). Never a 403 code or a warning page.
 */
import type { ReactNode } from "react";
import { ChevronLeft, Lock, RefreshCw, WifiOff } from "lucide-react";
import { appLinkClick } from "@edforge/config/school-context-channel";
import type { AppPath } from "@edforge/config/back";
import { useMediaQuery } from "../../../hooks/useMediaQuery";
import { Button } from "../../Button";
import { EmptyState } from "../../states/EmptyState";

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
  // The same query as the `touch:` variant: one Try again is drawn, never a hidden second one.
  const touch = useMediaQuery("(max-width: 1023px), (pointer: coarse)");
  return (
    <EmptyState
      role="alert"
      className={className}
      icon={<WifiOff />}
      title={title}
      description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again."
      action={
        inFoot && touch ? undefined : (
          <Button onClick={onRetry} className="[&_svg]:size-5">
            <RefreshCw aria-hidden="true" className="stroke-[1.75]" />
            {retryLabel}
          </Button>
        )
      }
    />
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
    <EmptyState
      className={className}
      icon={<Lock />}
      title={title}
      description={who}
      action={
        <a href={href} onClick={follow} className="ef-btn plain">
          <ChevronLeft aria-hidden="true" className="size-5!" />
          {back?.label ?? "Back to Today"}
        </a>
      }
    />
  );
}
