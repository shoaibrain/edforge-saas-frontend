/**
 * The rules of a section, each one sentence with its value inside (rulebook
 * 5.14, the approved transport rules): a grouped list, a leading icon on each
 * row, and the values as SettingValue chips. A read-only reader sees the same
 * sentences with the values in bold.
 */
import type { ComponentType, ReactNode } from "react";
import { cn, focusRing } from "../../../utils";

type Glyph = ComponentType<{
  className?: string;
  strokeWidth?: number;
  "aria-hidden"?: boolean | "true" | "false";
}>;

export function SettingsRules({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul
      role="list"
      className={cn(
        "m-0 list-none rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0",
        className,
      )}
    >
      {children}
    </ul>
  );
}

export interface SettingsRuleProps {
  icon: Glyph;
  /** The sentence, with SettingValue for each value. */
  children: ReactNode;
}

export function SettingsRule({ icon: Icon, children }: SettingsRuleProps) {
  return (
    <li className="flex items-start gap-3 border-t border-[rgb(var(--separator))] px-4 py-3.5 text-base leading-7 text-[rgb(var(--text-primary))] first:border-t-0">
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className="mt-1 h-5 w-5 flex-none text-[rgb(var(--text-secondary))]"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  );
}

export interface SettingValueProps {
  children: ReactNode;
  /** Read-only: the value in bold, with no control around it. */
  readOnly?: boolean;
  /** The value changed since the last save: outlined in the tint. */
  changed?: boolean;
  /** The id of the line that says what the change does (the save bar's summary). */
  describedBy?: string;
  onPress?: () => void;
}

export function SettingValue({
  children,
  readOnly,
  changed,
  describedBy,
  onPress,
}: SettingValueProps) {
  if (readOnly) return <b className="font-semibold">{children}</b>;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-describedby={changed ? describedBy : undefined}
      data-changed={changed ? "" : undefined}
      className={cn(
        "cursor-pointer rounded-[var(--radius-sm)] border-0 bg-[rgb(var(--tint-soft))] px-2 py-0.5 font-[inherit] font-semibold text-[rgb(var(--tint-ink))]",
        changed && "shadow-[inset_0_0_0_2px_rgb(var(--tint))]",
        focusRing,
      )}
    >
      {children}
    </button>
  );
}
