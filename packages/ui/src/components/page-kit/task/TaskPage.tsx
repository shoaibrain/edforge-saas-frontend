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
  /**
   * `task` (Bill students): 16 / 32 / 32px at the sides, 8px under the phone bar and 12px under the iPad bar.
   * `bring-in` (Import students): 16 / 24 / 32px at the sides, the steps right under the bar on touch, 12px over the title on a desktop.
   * @default "task"
   */
  variant?: "task" | "bring-in";
  className?: string;
}

export function TaskPage({
  children,
  variant = "task",
  className,
}: TaskPageProps) {
  const bp = useBreakpoint();
  const touch = useMediaQuery(TOUCH);
  const bringIn = variant === "bring-in";
  const pad =
    bp === "phone"
      ? cn("px-4 pb-40", bringIn ? "pt-0" : "pt-2")
      : bp === "tablet" || touch
        ? cn(bringIn ? "px-6 pt-0" : "px-8 pt-3", "pb-36")
        : cn("px-8 pb-28", bringIn && "pt-1");
  return (
    <div data-task-page="" className={cn(pad, className)}>
      {children}
    </div>
  );
}
