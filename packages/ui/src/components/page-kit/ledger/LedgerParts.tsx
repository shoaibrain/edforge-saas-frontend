/**
 * The parts around the grid (rulebook 5.8): the paper's stages, its facts
 * line with "Saved 10:42 AM" (FR-2) and Bring scores in, the side column's
 * cards (the paper's shape, Worth a look, Who enters what) and the layout that
 * puts that column beside the grid on a desktop and above it on an iPad.
 */
import type { ReactNode } from "react";
import { Check, Download } from "lucide-react";
import { cn } from "../../../utils";
import { Avatar } from "../../Avatar";
import { Button } from "../../Button";

export interface PaperStagesProps {
  steps: readonly string[];
  /** Index of the stage the paper is in. */
  current: number;
  label: string;
}

/** Scoring — Sent for checking — Checked — Locked. */
export function PaperStages({ steps, current, label }: PaperStagesProps) {
  return (
    <ol
      aria-label={label}
      className="m-0 mb-3.5 flex list-none flex-wrap items-center gap-1.5 p-0"
    >
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "cur" : "later";
        return (
          <li
            key={s}
            aria-current={state === "cur" ? "step" : undefined}
            data-state={state}
            className={cn(
              "flex items-center gap-1.5 text-sm leading-5.5",
              state === "done" && "text-[rgb(var(--text-secondary))]",
              state === "cur" && "font-semibold text-[rgb(var(--text-primary))]",
              state === "later" && "text-[rgb(var(--text-tertiary))]",
            )}
          >
            {i > 0 ? (
              <span
                aria-hidden="true"
                className="h-0 w-5 border-t-[1.5px] border-[rgb(var(--separator))]"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "grid h-5 w-5 flex-none place-items-center rounded-full",
                state === "done" &&
                  "bg-[rgb(var(--text-secondary))] text-[rgb(var(--background-secondary))]",
                state === "cur" && "border-2 border-[rgb(var(--text-primary))]",
                state === "later" && "border-[1.5px] border-[rgb(var(--text-tertiary))]",
              )}
            >
              {state === "done" ? (
                <Check className="h-3 w-3" strokeWidth={3} />
              ) : null}
            </span>
            {s}
          </li>
        );
      })}
    </ol>
  );
}

export interface LedgerStripProps {
  /** "Theory out of 75, passing 45 · Practical out of 25, passing 15". */
  facts: ReactNode;
  /** "Saved 10:42 AM", the offline line, or the sent and checked lines. */
  fresh?: ReactNode;
  /** `menu: false` when pressing it goes straight to a page. */
  bring?: { label: string; menu?: boolean; onPress: (anchor: HTMLButtonElement) => void };
}

export function LedgerStrip({ facts, fresh, bring }: LedgerStripProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        {facts}
      </span>
      <span className="flex-1" />
      {fresh}
      {bring ? (
        <Button
          variant="plain"
          type="button"
          id="ledger-bring"
          aria-haspopup={bring.menu === false ? undefined : "menu"}
          onClick={(e) => bring.onPress(e.currentTarget)}
        >
          <Download aria-hidden="true" strokeWidth={1.75} />
          {bring.label}
        </Button>
      ) : null}
    </div>
  );
}

/** A quiet line in the strip with its icon: "✓ Saved 10:42 AM". */
export function LedgerFresh({
  icon,
  children,
  live,
}: {
  icon?: ReactNode;
  children: ReactNode;
  live?: boolean;
}) {
  return (
    <span
      aria-live={live ? "polite" : undefined}
      data-ledger-fresh=""
      className="inline-flex items-center gap-1 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))] [&_svg]:h-4.5 [&_svg]:w-4.5 [&_svg]:stroke-[1.75]"
    >
      {icon}
      {children}
    </span>
  );
}

export interface LedgerLayoutProps {
  grid: ReactNode;
  /** The side column on a desktop. */
  rail?: ReactNode;
}

export function LedgerLayout({ grid, rail }: LedgerLayoutProps) {
  if (!rail) return <>{grid}</>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-7">
      <div>{grid}</div>
      <aside className="sticky top-19 flex flex-col gap-5">{rail}</aside>
    </div>
  );
}

export interface LedgerCardProps {
  title: string;
  children: ReactNode;
  className?: string;
}

export function LedgerCard({ title, children, className }: LedgerCardProps) {
  return (
    <section
      className={cn(
        "rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4",
        className,
      )}
    >
      <h2 className="m-0 mb-1 font-display text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">
        {title}
      </h2>
      {children}
    </section>
  );
}

export interface ShapeDot {
  key: string;
  value: number;
  low?: boolean;
  fresh?: boolean;
  title: string;
}

export interface LedgerShapeProps {
  dots: readonly ShapeDot[];
  outOf: number;
  pass: number;
  passLabel: string;
  /** Last term's middle score, where it is known: a short mark on the axis. */
  last?: number;
  lastLabel?: string;
  label: string;
  /** "Middle score 59, last term 60. 1 under the passing score." */
  caption: string;
}

/** One dot per score dropped into fifteen bins on 0..out of, the passing line dashed. */
export function LedgerShape({
  dots,
  outOf,
  pass,
  passLabel,
  last,
  lastLabel,
  label,
  caption,
}: LedgerShapeProps) {
  const bins = new Map<number, ShapeDot[]>();
  for (const d of dots) {
    const b = Math.min(14, Math.floor((d.value / outOf) * 15));
    bins.set(b, [...(bins.get(b) ?? []), d]);
  }
  return (
    <>
      <div
        role="img"
        aria-label={label}
        className="relative mt-3 mb-1 h-29.5 border-b border-[rgb(var(--separator))]"
      >
        {[...bins.entries()].map(([b, list]) => (
          <span
            key={b}
            className="absolute bottom-0 flex w-2.5 -translate-x-1/2 flex-col-reverse gap-0.5"
            style={{ left: `${((b + 0.5) / 15) * 100}%` }}
          >
            {list.map((d) => (
              <i
                key={d.key}
                title={d.title}
                data-fresh={d.fresh ? "" : undefined}
                className={cn(
                  "block h-2.5 w-2.5 rounded-full transition-transform duration-250 ease-[var(--ease-spring)]",
                  d.low
                    ? "bg-[rgb(var(--state-danger-mark))]"
                    : "bg-[rgb(var(--text-secondary))]",
                  d.fresh && "scale-150",
                )}
              />
            ))}
          </span>
        ))}
        <span
          className="absolute -top-1.5 bottom-0 border-l-[1.5px] border-dashed border-[rgb(var(--text-tertiary))]"
          style={{ left: `${(pass / outOf) * 100}%` }}
        >
          <b className="absolute -top-4 left-1 text-xs font-normal whitespace-nowrap text-[rgb(var(--text-tertiary))]">
            {passLabel}
          </b>
        </span>
        {last === undefined ? null : (
          <span
            title={lastLabel}
            className="absolute -bottom-1.25 h-2.5 border-l-[1.5px] border-[rgb(var(--text-primary))]"
            style={{ left: `${(last / outOf) * 100}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-xs text-[rgb(var(--text-tertiary))] tabular-nums">
        <span>0</span>
        <span>{outOf}</span>
      </div>
      <p className="m-0 mt-2.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        {caption}
      </p>
    </>
  );
}

export interface LedgerLookProps {
  name: string;
  line: string;
  onPress: () => void;
}

/** One row of Worth a look: the student's name takes you to their row. */
export function LedgerLook({ name, line, onPress }: LedgerLookProps) {
  return (
    <div className="flex items-start gap-2.5 border-t-[0.5px] border-[rgb(var(--separator))] py-2.5 text-sm leading-5 text-[rgb(var(--text-primary))] first-of-type:border-t-0">
      <Avatar name={name} decorative size="sm" className="flex-none md:touch:h-8 md:touch:w-8" />
      <div className="flex-1">
        <button
          type="button"
          onClick={onPress}
          className="min-h-7 cursor-pointer appearance-none border-0 bg-transparent p-0 text-start text-sm font-semibold text-[rgb(var(--tint-ink))]"
        >
          {name}
        </button>
        <div className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {line}
        </div>
      </div>
    </div>
  );
}

export function LedgerWhoLine({ part, count }: { part: string; count: string }) {
  return (
    <div className="flex justify-between gap-2 py-1.5 text-sm leading-5">
      <span>{part}</span>
      <span className="text-[rgb(var(--text-secondary))] tabular-nums">
        {count}
      </span>
    </div>
  );
}

/** A note about the whole paper above the grid: reading only, sent, a retest. */
export function LedgerBanner({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-3.5 flex items-start gap-3 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-sm leading-5 text-[rgb(var(--text-primary))] [&>svg]:mt-px [&>svg]:h-4.5 [&>svg]:w-4.5 [&>svg]:stroke-[1.75] [&>svg]:flex-none">
      {icon}
      <span className="flex-1">{children}</span>
    </div>
  );
}
