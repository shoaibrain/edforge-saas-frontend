/**
 * Enter scores on a phone (rulebook 5.8): one answer book at a time. Answer
 * books come back in hall order, not class order, so the exam number off the
 * cover finds the student; Next goes to the next book still to enter. The
 * class list shows every book with its scores.
 */
import { forwardRef, type ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import { cn } from "../../../utils";
import { PlainInput } from "../../forms/Plain";
import { Avatar } from "../../Avatar";

export interface ExamNumberFieldProps {
  placeholder: string;
  label: string;
  onInput: (value: string) => void;
}

export const ExamNumberField = forwardRef<HTMLInputElement, ExamNumberFieldProps>(
  function ExamNumberField({ placeholder, label, onInput }, ref) {
    return (
      <label className="mb-3.5 flex h-12 items-center gap-2.5 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-3.5">
        <Search aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" />
        <PlainInput
          ref={ref}
          inputMode="numeric"
          placeholder={placeholder}
          aria-label={label}
          onInput={(e) => onInput(e.currentTarget.value)}
          className="min-w-0 flex-1 border-0 bg-transparent text-phone-body font-semibold text-[rgb(var(--text-primary))] tabular-nums outline-none placeholder:font-normal placeholder:text-[rgb(var(--text-tertiary))]"
        />
      </label>
    );
  },
);

export interface AnswerBookProps {
  name: string;
  line: string;
  children: ReactNode;
  /** The row's say line. */
  say?: ReactNode;
  /** The total and grade so far. */
  result?: ReactNode;
  /** "Absent…" (left out when the book has a reason or the reader can't change it). */
  reason?: { label: string; onPress: (anchor: HTMLButtonElement) => void };
  next: { label: string; onPress: () => void };
}

export function AnswerBook({
  name,
  line,
  children,
  say,
  result,
  reason,
  next,
}: AnswerBookProps) {
  return (
    <div
      data-answer-book=""
      data-clarity-mask="true"
      className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4.5"
    >
      <div className="flex items-center gap-3">
        <Avatar name={name} decorative size="xl" />
        <div className="flex min-w-0 flex-col">
          <b className="text-phone-body leading-5.5 font-semibold">{name}</b>
          <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            {line}
          </span>
        </div>
      </div>
      {children}
      <div>{say}</div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {result}
        </span>
        <span className="flex-1" />
        {reason ? (
          <button
            type="button"
            aria-haspopup="menu"
            onClick={(e) => reason.onPress(e.currentTarget)}
            className="ef-press inline-flex h-10 cursor-pointer items-center rounded-[var(--radius-md)] border-0 bg-transparent px-4 text-sm font-semibold text-[rgb(var(--tint))]"
          >
            {reason.label}
          </button>
        ) : null}
        <button
          type="button"
          data-answer-book-next=""
          onClick={next.onPress}
          className="ef-press inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border-0 bg-[rgb(var(--background-tertiary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))]"
        >
          {next.label}
          <ChevronRight aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}

export interface AnswerBookFieldProps {
  label: string;
  children: ReactNode;
}

/** "Theory out of 75" over the book's one big score field. */
export function AnswerBookField({ label, children }: AnswerBookFieldProps) {
  return (
    <label className="my-2.5 flex flex-col gap-1">
      <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        {label}
      </span>
      {children}
    </label>
  );
}

/** A part another teacher enters: its name, who, and the score. */
export function AnswerBookReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-0.5 py-2.5">
      <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        {label}
      </span>
      <b className="tabular-nums">{value}</b>
    </div>
  );
}

export interface BookListRow {
  id: string;
  name: string;
  line: string;
  value: string;
}

export interface BookListProps {
  rows: readonly BookListRow[];
  onOpen: (id: string) => void;
  className?: string;
}

export function BookList({ rows, onOpen, className }: BookListProps) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-1",
        className,
      )}
    >
      {rows.map((r) => (
        <div
          key={r.id}
          role="button"
          tabIndex={0}
          data-open={r.id}
          onClick={() => onOpen(r.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen(r.id);
            }
          }}
          className="flex min-h-14 cursor-pointer items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-1.5"
        >
          <Avatar name={r.name} decorative className="h-9 w-9" />
          <span className="min-w-0 flex-1 text-phone-subhead leading-5 font-medium">
            {r.name}
            <span className="block text-phone-footnote leading-4.5 font-normal text-[rgb(var(--text-tertiary))]">
              {r.line}
            </span>
          </span>
          <span className="text-right text-phone-subhead font-semibold tabular-nums">
            {r.value}
          </span>
        </div>
      ))}
    </div>
  );
}
