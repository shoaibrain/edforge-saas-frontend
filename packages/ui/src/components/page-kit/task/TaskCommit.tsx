/**
 * A task's foot (BB-2, DK-16): the outcome in words above the way out, the
 * quiet choice and the one filled commit that names what it does. It lies flat
 * on the foot edge, never a floating pill, and a page with it has no dock (N-8).
 *
 * - Desktop: the bar spans from the sidebar's edge; outcome at the leading end,
 *   then the quiet button and the commit.
 * - Phone and a tablet in the hand: the outcome on its own line, then the way
 *   out as a glass circle (its name beside it on a tablet), the quiet button
 *   and the commit. With the keyboard up only the commit rides above it.
 * - When it can't run, the reason replaces the outcome (rubric 6).
 * - Finished (Bill students "issued"): there is nothing to cancel. On a phone
 *   and a tablet the foot keeps Done as the quiet button and the outcome's
 *   filled button as the commit ("See the invoices"); on a desktop there is
 *   no foot, the outcome's own buttons carry on.
 */
import { useEffect, useState, type ReactNode } from "react";
import { CircleAlert, Loader2, X, type LucideIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { cn, focusRingInset } from "../../../utils";
import { useBreakpoint } from "../../../hooks/useBreakpoint";
import { useMediaQuery } from "../../../hooks/useMediaQuery";
import { useKeyboardOpen } from "../../../hooks/useDeviceSignals";

export interface TaskCommitAction {
  label: string;
  /** A shorter name for a phone, where the foot has less room ("Draft"). */
  shortLabel?: string;
  /** Drawn before the filled button's label; not while it saves or has failed. */
  icon?: ReactNode;
  onPress: () => void;
  /** @default true */
  enabled?: boolean;
}

export interface TaskCommitProps {
  /** The outcome in words: "34 invoices · <b>$164,970</b> in total". */
  outcome?: ReactNode;
  /** Why the commit can't run yet; replaces the outcome. */
  blocked?: ReactNode;
  /** The way out ("Cancel"). The page asks before discarding changes. Its glyph is X, or a back chevron when the way out is the place the task came from. */
  wayOut?: Omit<TaskCommitAction, "icon"> & { icon?: LucideIcon };
  /** The quiet choice ("Keep as draft"). */
  quiet?: TaskCommitAction;
  /** The one filled button, naming the result with its count. Left out while there is nothing to commit (a question to answer first, no access): the foot is the way out alone. */
  commit?: TaskCommitAction;
  /** Finished: no way out and no outcome line; `quiet` is Done and `commit` the outcome's next step. No foot on a desktop. */
  finished?: boolean;
  /** Saving: the commit shows this label ("Saving…") and waits. */
  busy?: string;
  /** The save failed (FR-4): this line sits beside the commit, which becomes "Try again". */
  failed?: ReactNode;
  /**
   * The line is a footnote (13/18, plain figures). `true` on touch only, as Enter scores draws it;
   * "always" on a computer too, as the cover sheet names the teacher there.
   */
  footnote?: boolean | "always";
}

const TOUCH = "(hover: none) and (pointer: coarse)";

/** The scroll edge behind the bar: content fades under it as it scrolls (BB-1). */
const EDGE =
  "before:pointer-events-none before:absolute before:inset-x-0 before:-top-5 before:bottom-0 before:-z-10 before:[background:linear-gradient(var(--scroll-edge-bg),var(--scroll-edge-bg)),var(--scroll-edge-bg)] before:[-webkit-backdrop-filter:var(--scroll-edge-filter)] before:[backdrop-filter:var(--scroll-edge-filter)] before:[mask-image:linear-gradient(to_top,black_calc(100%-24px),transparent)] before:content-['']";

function useKeyboardInset(open: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) {
      setInset(0);
      return;
    }
    const read = () =>
      setInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    read();
    vv.addEventListener("resize", read);
    vv.addEventListener("scroll", read);
    return () => {
      vv.removeEventListener("resize", read);
      vv.removeEventListener("scroll", read);
    };
  }, [open]);
  return inset;
}

export function TaskCommit({
  outcome,
  blocked,
  wayOut,
  quiet,
  commit,
  finished,
  busy,
  failed,
  footnote,
}: TaskCommitProps) {
  const { t } = useTranslation("common");
  const bp = useBreakpoint();
  const touch = useMediaQuery(TOUCH);
  const phone = bp === "phone";
  const tablet = !phone && (touch || bp === "tablet");
  const keyboard = useKeyboardOpen();
  const kbInset = useKeyboardInset(keyboard && (phone || tablet));
  const line = finished ? null : failed ? (
    <>
      <CircleAlert
        aria-hidden="true"
        strokeWidth={1.75}
        className="mt-0.5 h-4.5 w-4.5 flex-none"
      />
      <span className="min-w-0">{failed}</span>
    </>
  ) : (
    (blocked ?? outcome)
  );
  const WayOutIcon = wayOut?.icon ?? X;
  const enabled = commit?.enabled !== false && !blocked && !busy;
  const lineId = failed
    ? "task-commit-failed"
    : blocked
      ? "task-commit-blocked"
      : undefined;
  const lineTone = failed
    ? "text-[rgb(var(--state-danger-fg))]"
    : "text-[rgb(var(--text-secondary))]";

  const filled = commit && (
    <button
      type="button"
      data-task-commit=""
      onClick={commit.onPress}
      disabled={!enabled}
      aria-describedby={lineId}
      aria-busy={busy ? true : undefined}
      className={cn(
        "ef-press inline-flex items-center justify-center gap-2 font-semibold",
        "bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] disabled:cursor-not-allowed disabled:opacity-45",
        busy && "disabled:opacity-100",
        focusRingInset,
        phone || tablet
          ? "min-h-13.5 min-w-0 flex-1 basis-0 rounded-full px-3.5 py-1 text-phone-body leading-5"
          : "min-h-11 rounded-[var(--radius-md)] px-4.5 text-phone-subhead",
        tablet && "min-w-70 flex-initial basis-auto",
      )}
    >
      {busy ? <Loader2 className="h-4 w-4 flex-none motion-safe:animate-spin" aria-hidden="true" /> : !failed && commit.icon}
      {busy ??
        (failed
          ? t("tryAgain", { defaultValue: "Try again" })
          : phone
            ? (commit.shortLabel ?? commit.label)
            : commit.label)}
    </button>
  );

  if (phone || tablet) {
    const lead = wayOut && !finished && (
      <button
        type="button"
        data-task-way-out=""
        onClick={wayOut.onPress}
        aria-label={wayOut.label}
        className={cn(
          "ef-glass-clear-control ef-press relative inline-flex h-13.5 flex-none items-center justify-center rounded-full text-[rgb(var(--text-primary))]",
          tablet
            ? "max-w-55 gap-1.5 pr-5 pl-3.5 text-base leading-5 font-semibold"
            : "w-13.5",
          focusRingInset,
        )}
      >
        <WayOutIcon
          aria-hidden="true"
          className={cn(
            "stroke-2 text-[rgb(var(--tint))]",
            tablet ? "h-6 w-6" : "h-5.5 w-5.5",
          )}
        />
        {tablet ? (
          <span className="whitespace-nowrap">{wayOut.label}</span>
        ) : null}
      </button>
    );
    const plain = quiet && (
      <button
        type="button"
        onClick={quiet.onPress}
        disabled={quiet.enabled === false}
        className={cn(
          "ef-press inline-flex h-13.5 flex-initial items-center justify-center rounded-full px-3.5 text-phone-body leading-5 font-semibold text-[rgb(var(--tint))]",
          "disabled:cursor-not-allowed disabled:opacity-45",
          focusRingInset,
        )}
      >
        {phone ? (quiet.shortLabel ?? quiet.label) : quiet.label}
      </button>
    );
    // A sibling of the page, as the design draws it: the foot is the shell's, not part of what is being filled in.
    return createPortal(
      <div
        data-task-foot={phone ? "phone" : "tablet"}
        style={keyboard ? { bottom: kbInset } : undefined}
        className={cn(
          "fixed inset-x-0 bottom-0 z-[9] flex flex-wrap items-center gap-2",
          phone ? "px-2.5 pt-2.5 pb-6" : "justify-center px-8 pt-3 pb-7",
          keyboard && "pb-2",
          EDGE,
        )}
      >
        {line && !keyboard ? (
          <div
            id={lineId}
            role={failed ? "alert" : undefined}
            className={cn(
              "order-first basis-full",
              footnote ? "text-phone-footnote" : "text-sm tabular-nums",
              "leading-4.5",
              failed
                ? cn(
                    "flex items-start gap-1.5 rounded-[var(--radius-lg)] px-4 py-3 text-start",
                    phone && "ef-glass",
                  )
                : "px-2.5 text-center [&_b]:text-[rgb(var(--text-primary))]",
              lineTone,
            )}
          >
            {line}
          </div>
        ) : null}
        {keyboard ? null : lead}
        {keyboard ? null : plain}
        {filled}
      </div>,
      document.body,
    );
  }

  // Finished on a desktop: the outcome's own buttons carry on; no foot.
  if (finished || (!commit && !line)) return null;

  return (
    <div
      data-task-foot="desktop"
      className={cn(
        "fixed right-0 bottom-0 left-[var(--shell-main-left,var(--sidebar))] z-[9] flex items-center gap-3 px-8 pt-3.5 pb-5",
        EDGE,
      )}
    >
      <span
        id={lineId}
        role={failed ? "alert" : undefined}
        className={cn(
          "min-w-0 flex-1",
          // The leading follows the size: a text size class merged after it drops it. The footnote is drawn
          // at 18px; the outcome line keeps its size's own leading, as the other tasks draw it.
          footnote === "always" ? "text-phone-footnote leading-4.5" : "text-sm tabular-nums",
          // A save that failed is drawn at 18px too, whichever size it takes.
          failed && "leading-4.5",
          failed
            ? "flex items-start gap-1.5"
            : "[&_b]:text-[rgb(var(--text-primary))]",
          lineTone,
        )}
      >
        {line}
      </span>
      {quiet && !finished ? (
        <button
          type="button"
          onClick={quiet.onPress}
          disabled={quiet.enabled === false}
          className={cn(
            "ef-press inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-4.5 text-phone-subhead font-semibold text-[rgb(var(--tint))]",
            "disabled:cursor-not-allowed disabled:opacity-45",
            focusRingInset,
          )}
        >
          {quiet.label}
        </button>
      ) : null}
      {filled}
    </div>
  );
}
