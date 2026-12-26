/**
 * A settings page (rulebook 5.14, School day): grouped sections at reading
 * width (L-3, 680px) under the page head. 16px at the sides of a phone, 24px
 * on an iPad and 32px on a desktop. The save bar is the forms kit's SaveBar;
 * the page keeps room for it at the foot.
 */
import type { ReactNode } from "react";
import { cn } from "../../../utils";
import { useBreakpoint } from "../../../hooks/useBreakpoint";
import { useMediaQuery } from "../../../hooks/useMediaQuery";

const TOUCH = "(hover: none) and (pointer: coarse)";

export interface SettingsPageProps {
  /** The page head (PageHead), drawn above the reading column at full width. */
  head?: ReactNode;
  /** A whole-page line above the sections, such as the offline banner. */
  banner?: ReactNode;
  children: ReactNode;
  /** The region is still loading (aria-busy). */
  busy?: boolean;
  className?: string;
  /** The page draws its sections in columns, across the full width (design .cols2). */
  wide?: boolean;
}

export function SettingsPage({
  head,
  banner,
  children,
  busy,
  className,
  wide,
}: SettingsPageProps) {
  const bp = useBreakpoint();
  const touch = useMediaQuery(TOUCH);
  const pad =
    bp === "phone"
      ? "px-4 pt-2 pb-10"
      : bp === "tablet" || touch
        ? "px-6 pb-10"
        : "px-8 pb-10";
  return (
    <div data-settings-page="" className={cn(pad, className)}>
      {head}
      {banner}
      <div className={wide ? undefined : "max-w-170"} aria-busy={busy || undefined}>
        {children}
      </div>
    </div>
  );
}
