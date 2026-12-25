/**
 * A task page's margins (rulebook 5.4, Bill students): 16px at the sides of a
 * phone with 8px under its bar, 32px on an iPad with 12px under its bar, and
 * 32px on a desktop, where the page head opens the page. The foot keeps room
 * so the last step scrolls clear of the commit bar.
 */
import type { ReactNode } from "react";
import { cn } from "../../../utils";
import { useBreakpoint } from "../../../hooks/useBreakpoint";
import { useMediaQuery } from "../../../hooks/useMediaQuery";

const TOUCH = "(hover: none) and (pointer: coarse)";

export interface TaskPageProps {
  children: ReactNode;
  className?: string;
}

export function TaskPage({ children, className }: TaskPageProps) {
  const bp = useBreakpoint();
  const touch = useMediaQuery(TOUCH);
  const pad =
    bp === "phone"
      ? "px-4 pt-2 pb-40"
      : bp === "tablet" || touch
        ? "px-8 pt-3 pb-36"
        : "px-8 pb-28";
  return (
    <div data-task-page="" className={cn(pad, className)}>
      {children}
    </div>
  );
}
