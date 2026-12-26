/**
 * The Public door (rulebook 5.12): the school's own page for someone not
 * signed in. No dock, no sidebar. A focused column, at most 440px of words,
 * with the EdForge mark above it; one real thing (the school's paper the
 * person's day came from, or the letter that holds their code) stands beside
 * it and leads on a phone. With nothing to show it is one column, and the
 * school's crest stands small above the title. Kit: docs.css `.ed-door`,
 * onboarding ob.css `.obh1`, `.oblede`, `.ofld`, `.obact`, `.obfoot`.
 */
import { useId, type ReactNode } from "react";
import { cn } from "../../../utils";
import { PlainInput } from "../../forms/Plain";

export interface DoorProps {
  /** The title, lede, fields and actions. */
  children: ReactNode;
  /** The school's crest and name above the title (`DoorCrest`). */
  crest?: ReactNode;
  /** The one real thing beside the column: a paper, a letter, the person's day. */
  side?: ReactNode;
  /**
   * How the side sits on a phone. `made`: the person's day, after the form.
   * `letter`: the letter with the code, small, above the form. Otherwise the
   * side leads.
   */
  sideOn?: "made" | "letter";
  /** One line at the foot: "Not Claire? Close this link". */
  foot?: ReactNode;
  /** Beside the word mark, on a wide screen ("Sign in"). */
  headerEnd?: ReactNode;
  className?: string;
}

export function Door({
  children,
  crest,
  side,
  sideOn,
  foot,
  headerEnd,
  className,
}: DoorProps) {
  const letter = sideOn === "letter";
  return (
    <div
      data-door=""
      className={cn(
        "grid min-h-dvh bg-[rgb(var(--background-primary))] phone:flex phone:flex-col",
        side ? "grid-cols-2" : "grid-cols-1",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col px-14 pt-7 pb-8 md:touch:px-10 md:touch:pt-6 md:touch:pb-7 phone:flex-1 phone:px-4 phone:pt-0 phone:pb-4">
        <header className="flex min-h-9 items-center justify-between phone:hidden">
          <DoorMark />
          {headerEnd}
        </header>
        <main
          className={cn(
            "m-auto w-full max-w-110 py-8 phone:m-0 phone:flex phone:max-w-none phone:flex-col phone:pt-6 phone:pb-0",
            letter ? "phone:flex-none" : "phone:flex-1",
            letter || sideOn === "made" ? "[--door-act:1.5rem]" : undefined,
          )}
        >
          {crest}
          {children}
        </main>
        {foot ? (
          <footer
            className={cn(
              "mx-auto w-full max-w-110 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))] phone:text-center phone:text-balance",
              letter ? "phone:mt-6" : "phone:mt-3",
            )}
          >
            {foot}
          </footer>
        ) : null}
      </div>
      {side ? (
        <div
          data-door-side=""
          className={cn(
            "grid min-w-0 place-items-center overflow-hidden bg-[rgb(var(--background-tertiary))] p-12 md:touch:p-8 phone:block",
            sideOn === "made"
              ? "phone:order-1 phone:px-4 phone:pt-6 phone:pb-8"
              : letter
                ? "phone:order-first phone:px-4 phone:pt-5 phone:pb-1"
                : "phone:order-first phone:px-4 phone:py-5",
          )}
        >
          {side}
        </div>
      ) : null}
    </div>
  );
}

/** The EdForge word mark at the top of the column (`.obmark`). */
export function DoorMark() {
  return (
    <span className="ef-display inline-flex items-center text-[1.1875rem] leading-[1.15] tracking-[-0.01em] text-[rgb(var(--text-primary))]">
      EdForge
    </span>
  );
}

/** The school's crest, small, above the title (`.ed-crest`). */
export function DoorCrest({ crest, name }: { crest: ReactNode; name: string }) {
  return (
    <div className="mb-7 flex items-center gap-3">
      {crest}
      <b className="text-phone-body leading-6 font-semibold text-[rgb(var(--text-primary))]">
        {name}
      </b>
    </div>
  );
}

/** One quiet line above the title on a phone: the first thing of the person's day (`.ob-peek`). */
export function DoorPeek({
  lead,
  children,
}: {
  lead: string;
  children: ReactNode;
}) {
  return (
    <p className="mt-0 mb-4 text-sm leading-5 text-[rgb(var(--text-secondary))]">
      <b className="font-semibold text-[rgb(var(--text-primary))]">{lead}</b>
      {" · "}
      {children}
    </p>
  );
}

export function DoorTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="ef-display m-0 mb-2.5 text-4xl leading-10.5 tracking-[-0.015em] text-balance text-[rgb(var(--text-primary))] phone:text-3xl phone:leading-9">
      {children}
    </h1>
  );
}

export function DoorLede({ children }: { children: ReactNode }) {
  return (
    <p className="mt-0 mb-7 text-phone-body leading-6.5 text-pretty text-[rgb(var(--text-secondary))] phone:mb-5 phone:text-base phone:leading-6">
      {children}
    </p>
  );
}

export interface DoorFieldProps {
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  hint?: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
  inputMode?: "text" | "email";
}

/** A labelled field with its hint under it (`.ofld`). */
export function DoorField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = "text",
  autoComplete,
  autoFocus,
  readOnly,
  inputMode,
}: DoorFieldProps) {
  const id = useId();
  return (
    <div className="mb-4.5 flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]"
      >
        {label}
      </label>
      <PlainInput
        id={id}
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        readOnly={readOnly}
        inputMode={inputMode}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-phone-body leading-5.5 text-[rgb(var(--text-primary))] outline-none placeholder:text-[rgb(var(--text-secondary))] focus:outline-2 focus:outline-solid focus:-outline-offset-1 focus:outline-[rgb(var(--tint))]"
      />
      {hint ? (
        <span
          id={`${id}-hint`}
          className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]"
        >
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/** The way on (`.obact`): one filled button, 48px; on a phone it spans the column at its foot. */
export function DoorActions({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 phone:mt-[var(--door-act,auto)] phone:flex-col phone:items-stretch phone:pt-6 [&_.ef-btn.filled]:min-h-12 [&_.ef-btn.filled]:px-6 [&_.ef-btn]:leading-[1.55] phone:[&_.ef-btn]:leading-[1.4] md:touch:[&_.ef-btn]:leading-[1.4] phone:[&_.ef-btn]:justify-center phone:[&_.ef-btn]:text-base md:touch:[&_.ef-btn]:text-base">
      {children}
    </div>
  );
}

/** A link in the foot ("Close this link"), the kit's `.oblink`. */
export function DoorLink({
  children,
  onPress,
}: {
  children: ReactNode;
  onPress?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="inline-block min-h-6 cursor-pointer border-0 bg-transparent p-0 leading-6 font-semibold text-[rgb(var(--tint-ink))]"
    >
      {children}
    </button>
  );
}
