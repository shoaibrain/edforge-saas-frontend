/**
 * A note above a task's steps that says what is true right now, such as
 * being offline (the frame's `.f-off`): a quiet card with its icon centred
 * beside the words. Never a banner or a warning colour.
 */
import type { ComponentType, ReactNode } from "react";
import { cn } from "../../../utils";

export interface TaskNoteProps {
  icon: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  children: ReactNode;
  className?: string;
}

export function TaskNote({ icon: Icon, children, className }: TaskNoteProps) {
  return (
    <div
      role="status"
      className={cn(
        "mb-3.5 flex items-center gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))] py-2.5 pr-3 pl-3.5 text-sm leading-5.5 text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] [&_b]:font-semibold [&_b]:text-[rgb(var(--text-primary))]",
        className,
      )}
    >
      <Icon aria-hidden="true" className="h-5 w-5 flex-none" />
      <span>{children}</span>
    </div>
  );
}
