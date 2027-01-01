/**
 * The desktop page head the kit draws for a pushed page (K.header): the way
 * back as a tint link with its chevron, the page's h1 in the display face, one
 * line beneath it and the page's actions at the trailing end. Shared by the
 * Task, Settings, Bring in, Record and Table pages. Phones and tablets in the
 * hand name the page in the shell's bar instead (N-8), so a page renders this
 * only on a desktop.
 */
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import type { AppPath } from "@edforge/config/back";
import { cn, focusRing } from "../../../utils";
import { PageSchoolLine } from "../../hig/PageSchoolLine";

export interface PageHeadBack {
  /** The previous place's name, never just "Back". */
  label: string;
  to?: AppPath;
  onPress?: () => void;
}

export interface PageHeadProps {
  back?: PageHeadBack;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  /** In the hand, name the school under the title (the sidebar does it on a computer). */
  schoolLine?: boolean;
  className?: string;
}

export function PageHead({
  back,
  title,
  sub,
  actions,
  schoolLine,
  className,
}: PageHeadProps) {
  const backClass = cn(
    "mb-1 inline-flex items-center gap-0.5 text-sm leading-5.5 font-medium text-[rgb(var(--tint))]",
    focusRing,
  );
  return (
    <div data-page-head="" className={className}>
      {back ? (
        back.to ? (
          <a
            href={back.to}
            onClick={
              back.onPress
                ? (e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    back.onPress?.();
                  }
                : undefined
            }
            className={backClass}
          >
            <ChevronLeft aria-hidden="true" className="h-4.5 w-4.5" />
            {back.label}
          </a>
        ) : (
          <button type="button" onClick={back.onPress} className={backClass}>
            <ChevronLeft aria-hidden="true" className="h-4.5 w-4.5" />
            {back.label}
          </button>
        )
      ) : null}
      <div
        className={cn(
          "mt-2 mb-5 flex items-start gap-3",
          sub ? "phone:mb-4" : undefined,
        )}
      >
        <div className="min-w-0 flex-1">
          <h1 className="large-title m-0 text-[rgb(var(--text-primary))] md:touch:text-2xl md:touch:leading-7.5">
            {title}
          </h1>
          {schoolLine ? <PageSchoolLine className="hidden touch:flex phone:[&>button]:mt-3.75" /> : null}
          {sub ? (
            <p
              className={cn(
                "mt-1 mb-0 text-sm leading-5 text-[rgb(var(--text-secondary))] phone:text-phone-subhead phone:leading-5.5",
                schoolLine ? undefined : "phone:mt-3.5",
              )}
            >
              {sub}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="-mt-1 flex flex-none items-center gap-3">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}
