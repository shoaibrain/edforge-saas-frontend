/**
 * A task page's own button on a desktop (kit `ef-btn`): 40px, the medium
 * radius, 14px semibold. `filled` is the page's one filled button (P-2);
 * `gray` is a quiet choice on a gray fill; otherwise it is plain tint words.
 */
import type { ComponentType } from "react";
import { cn, focusRing } from "../../../utils";

export interface TaskActionProps {
  label: string;
  icon?: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  onPress: () => void;
  filled?: boolean;
  gray?: boolean;
  enabled?: boolean;
  className?: string;
}

export function TaskAction({
  label,
  icon: Icon,
  onPress,
  filled,
  gray,
  enabled = true,
  className,
}: TaskActionProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={!enabled}
      className={cn(
        "ef-press inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45",
        filled
          ? "bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]"
          : gray
            ? "bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]"
            : "text-[rgb(var(--tint))]",
        focusRing,
        className,
      )}
    >
      {Icon ? <Icon aria-hidden="true" className="h-4 w-4" /> : null}
      {label}
    </button>
  );
}
