/**
 * The grid of one paper's scores (rulebook 5.8, Enter scores): a row per
 * student, a column per part of the paper ("Theory /75"), the total with its
 * grade, and ⋯ at the end of a row for absent, leave and the history. Figures
 * are tabular (T-3); no roll numbers (W-9), no side stripe (C-3).
 */
import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { cn } from "../../../utils";
import { PlainInput } from "../../forms/Plain";
import { Avatar } from "../../Avatar";

export interface LedgerPartHead {
  id: string;
  label: string;
  outOf: number;
  /** Who enters this part, when it isn't the reader ("Ryan"). */
  by?: string;
}

export interface LedgerGridProps {
  parts: readonly LedgerPartHead[];
  studentLabel: string;
  total: { label: string; outOf: number };
  /** The name of the last, ⋯ column; left out when the reader can't change rows. */
  moreLabel?: string;
  children: ReactNode;
  className?: string;
}

const HEAD =
  "sticky top-0 z-[2] border-b-[0.5px] border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-left text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]";

export function LedgerOf({ children, block }: { children: ReactNode; block?: boolean }) {
  return (
    <span
      className={cn(
        "text-phone-footnote font-normal text-[rgb(var(--text-tertiary))]",
        block ? "m-0 block" : "ml-1",
      )}
    >
      {children}
    </span>
  );
}

export function LedgerGrid({
  parts,
  studentLabel,
  total,
  moreLabel,
  children,
  className,
}: LedgerGridProps) {
  return (
    <table
      data-ledger=""
      data-clarity-mask="true"
      className={cn(
        "w-full border-separate border-spacing-0 overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] text-sm leading-5.5",
        className,
      )}
    >
      <thead>
        <tr>
          <th scope="col" className={HEAD}>
            {studentLabel}
          </th>
          {parts.map((p) => (
            <th key={p.id} scope="col" className={cn(HEAD, "w-28 text-center")}>
              {p.label}
              <LedgerOf>/{p.outOf}</LedgerOf>
              {p.by ? <LedgerOf block>{p.by}</LedgerOf> : null}
            </th>
          ))}
          <th scope="col" className={cn(HEAD, "w-24 pr-4 text-right")}>
            {total.label}
            <LedgerOf>/{total.outOf}</LedgerOf>
          </th>
          {moreLabel ? (
            <th scope="col" className={HEAD}>
              <span className="sr-only">{moreLabel}</span>
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

const CELL =
  "border-b-[0.5px] border-[rgb(var(--separator))] px-3 py-2 align-middle [tr:last-child>&]:border-b-0";

export interface LedgerRowProps {
  rowId: string;
  /** The next book to type: a quiet fill on the row. */
  current?: boolean;
  children: ReactNode;
}

export function LedgerRow({ rowId, current, children }: LedgerRowProps) {
  return (
    <tr
      data-row={rowId}
      data-current={current ? "" : undefined}
      className="[&[data-current]>td]:bg-[rgb(var(--background-tertiary))]"
    >
      {children}
    </tr>
  );
}

export interface LedgerStudentProps {
  name: string;
  /** "Exam no. 1001 · ID 2022-0708". */
  line: string;
  /** The row's say line, under the name. */
  say?: ReactNode;
}

export function LedgerStudent({ name, line, say }: LedgerStudentProps) {
  return (
    <td className={CELL}>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={name} decorative size="md" />
        <div className="min-w-0">
          <div className="text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">
            {name}
          </div>
          <div className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            {line}
          </div>
          {say}
        </div>
      </div>
    </td>
  );
}

export function LedgerPartCell({ children }: { children?: ReactNode }) {
  return <td className={cn(CELL, "w-28 text-center")}>{children}</td>;
}

export function LedgerTotalCell({ children }: { children?: ReactNode }) {
  return <td className={cn(CELL, "w-24 pr-4 text-right")}>{children}</td>;
}

export interface LedgerMoreCellProps {
  label: string;
  onPress: (anchor: HTMLButtonElement) => void;
}

export function LedgerMoreCell({ label, onPress }: LedgerMoreCellProps) {
  return (
    <td className={cn(CELL, "w-10 p-0")}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-label={label}
        onClick={(e) => onPress(e.currentTarget)}
        className="ef-press inline-flex min-h-8 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border-0 bg-transparent px-1.5 text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--tint-soft))]"
      >
        <MoreHorizontal aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.75} />
      </button>
    </td>
  );
}

export type ScoreTone = "bad" | "ask";

export interface ScoreInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "type"> {
  tone?: ScoreTone;
  /** The phone's one big field on an answer book. */
  big?: boolean;
}

/** One score box: decimal keys, the whole value selected on focus. */
export const ScoreInput = forwardRef<HTMLInputElement, ScoreInputProps>(
  function ScoreInput({ tone, big, className, onFocus, ...rest }, ref) {
    return (
      <PlainInput
        ref={ref}
        inputMode="decimal"
        autoComplete="off"
        data-tone={tone}
        aria-invalid={tone === "bad" ? true : undefined}
        onFocus={(e) => {
          e.currentTarget.select();
          onFocus?.(e);
        }}
        className={cn(
          "border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] text-center font-semibold text-[rgb(var(--text-primary))] tabular-nums outline-none",
          "focus:border-[rgb(var(--tint))] focus:ring-3 focus:ring-[rgb(var(--tint-soft))]",
          tone === "bad" && "border-[rgb(var(--state-danger-fg))]",
          tone === "ask" && "border-[rgb(var(--state-warning-fg))]",
          big
            ? "h-16 w-full rounded-[var(--radius-lg)] font-display text-4xl leading-none"
            : "h-11 w-18 rounded-[var(--radius-md)] text-phone-body leading-none",
          className,
        )}
        {...rest}
      />
    );
  },
);

/** A part's score the reader can't change: the figure, or a dash. */
export function ScoreValue({ value }: { value: string }) {
  return (
    <span className="inline-flex min-w-18 flex-col items-center text-phone-body leading-5.5 font-semibold text-[rgb(var(--text-primary))] tabular-nums">
      {value === "" ? (
        <span className="text-[rgb(var(--text-secondary))]">–</span>
      ) : (
        value
      )}
    </span>
  );
}

export interface ReasonChipProps {
  label: string;
  /** "Absent, Leo Morgan. Change". */
  ariaLabel: string;
  onPress: (anchor: HTMLButtonElement) => void;
}

/** Absent, On leave, Exempt or Withheld in place of the scores: a real state (rulebook 5.8). */
export function ReasonChip({ label, ariaLabel, onPress }: ReasonChipProps) {
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-label={ariaLabel}
      onClick={(e) => onPress(e.currentTarget)}
      className="ef-press inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border-0 bg-[rgb(var(--background-tertiary))] px-3 text-phone-footnote font-semibold whitespace-nowrap text-[rgb(var(--text-primary))]"
    >
      {label}
      <ChevronDown aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.75} />
    </button>
  );
}

export type SayTone = "warn" | "danger" | "neutral";

export interface LedgerSayProps {
  tone: SayTone;
  children: ReactNode;
}

/** The row speaks under the name: a question, a stop, or what a reason means. */
export function LedgerSay({ tone, children }: LedgerSayProps) {
  return (
    <div
      data-say={tone}
      className={cn(
        "mt-1.5 flex flex-wrap items-center gap-2 text-phone-footnote leading-4.5",
        tone === "warn" && "text-[rgb(var(--state-warning-fg))]",
        tone === "danger" && "text-[rgb(var(--state-danger-fg))]",
        tone === "neutral" && "text-[rgb(var(--text-secondary))]",
      )}
    >
      {children}
    </div>
  );
}

export interface SayButtonProps {
  kind: "gray" | "plain";
  onPress: () => void;
  children: ReactNode;
}

export function SayButton({ kind, onPress, children }: SayButtonProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        "ef-press inline-flex h-8 min-h-8 cursor-pointer items-center rounded-[var(--radius-md)] border-0 px-3 text-phone-footnote leading-4.5 font-semibold",
        kind === "gray"
          ? "bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]"
          : "bg-transparent text-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]",
      )}
    >
      {children}
    </button>
  );
}

export interface LedgerResultProps {
  /** "60 · D", or empty for a dash. */
  value?: string;
  /** "GP 1.0" or "Theory under 60%". */
  line?: string;
  fail?: boolean;
}

export function LedgerResult({ value, line, fail }: LedgerResultProps) {
  if (!value)
    return (
      <span className="text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-secondary))]">
        –
      </span>
    );
  return (
    <span
      className={cn(
        "text-phone-subhead leading-5 font-semibold whitespace-nowrap tabular-nums",
        fail && "text-[rgb(var(--state-danger-fg))]",
      )}
    >
      {value}
      {line ? (
        <small className="block text-phone-footnote leading-4.5 font-normal text-[rgb(var(--text-secondary))]">
          {line}
        </small>
      ) : null}
    </span>
  );
}

export function LedgerHint({ children }: { children?: ReactNode }) {
  return (
    <p className="m-0 px-1 pt-5.75 pb-2.5 touch:pt-5.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-tertiary))]">
      {children}
    </p>
  );
}
