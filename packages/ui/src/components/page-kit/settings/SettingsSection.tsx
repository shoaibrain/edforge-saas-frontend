/**
 * One section of a settings page (rulebook 5.14, T-6): the group label, the
 * scope line under it (SettingsScope, drawn only with two or more schools,
 * SC-1), the grouped rules, and an optional footnote under the group that says
 * what else reads these values.
 */
import { useId, type ReactNode } from "react";
import { cn } from "../../../utils";

export interface SettingsSectionProps {
  title: ReactNode;
  /** The scope line (SettingsScope). */
  scope?: ReactNode;
  /** The footnote under the group. */
  foot?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SettingsSection({
  title,
  scope,
  foot,
  children,
  className,
}: SettingsSectionProps) {
  const id = useId();
  return (
    <section
      data-settings-section=""
      aria-labelledby={id}
      className={cn("mb-6", className)}
    >
      <div className="mx-1 mb-2 flex items-baseline gap-2">
        <h2
          id={id}
          className="m-0 flex-1 font-display text-lg leading-6.5 font-semibold [font-variation-settings:'wdth'_88] text-[rgb(var(--text-primary))]"
        >
          {title}
        </h2>
      </div>
      {scope}
      {children}
      {foot ? <SettingsFoot>{foot}</SettingsFoot> : null}
    </section>
  );
}

/** The quiet line under a group (the kit's `.gf`). */
export function SettingsFoot({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "mx-4 mt-1.5 mb-0 text-xs leading-4 text-[rgb(var(--text-tertiary))]",
        className,
      )}
    >
      {children}
    </p>
  );
}
