/**
 * A glass menu that opens beside the control that asked for it (R-45), never a
 * new page: each choice is a name with one short line under it saying what it
 * means. With `checked` the choices are a radio group (menuitemradio). Opens
 * under its anchor, above it when there is no room, focuses its first choice;
 * arrows, Home and End move, Escape and a tap outside close it.
 */
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../../utils";

export interface ChoiceMenuItem {
  id: string;
  label: string;
  line?: string;
  /** Draws a divider above this choice. */
  divider?: boolean;
  /** A plain action among radio choices ("History of this score"). */
  action?: boolean;
}

export interface ChoiceMenuProps {
  anchor: HTMLElement | null;
  items: readonly ChoiceMenuItem[];
  /** The chosen id: the menu is a radio group. */
  checked?: string;
  label: string;
  onChoose: (id: string) => void;
  onClose: () => void;
}

export function ChoiceMenu({
  anchor,
  items,
  checked,
  label,
  onChoose,
  onClose,
}: ChoiceMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const r = anchor.getBoundingClientRect();
    const h = ref.current.offsetHeight;
    const left = Math.min(window.innerWidth - 312, Math.max(8, r.left));
    let top = r.bottom + 6 + window.scrollY;
    if (r.bottom + h > window.innerHeight - 8)
      top = Math.max(8, r.top - h - 6) + window.scrollY;
    setPos({ left, top });
  }, [anchor]);

  useEffect(() => {
    if (!pos) return;
    ref.current
      ?.querySelector<HTMLButtonElement>("button")
      ?.focus({ preventScroll: true });
  }, [pos]);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [anchor, onClose]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
    );
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (e.key === "ArrowDown") next = (at + 1) % all.length;
    else if (e.key === "ArrowUp") next = (at - 1 + all.length) % all.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = all.length - 1;
    else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      anchor?.focus({ preventScroll: true });
      return;
    } else if (e.key === "Tab") {
      onClose();
      return;
    } else return;
    e.preventDefault();
    all[next]?.focus();
  };

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKey}
      data-choice-menu=""
      style={
        pos
          ? { left: pos.left, top: pos.top }
          : { left: 0, top: 0, visibility: "hidden" }
      }
      className="ef-glass absolute z-20 w-75 rounded-[var(--radius-lg)] p-1.5"
    >
      {items.map((it) => (
        <Fragment key={it.id}>
          {it.divider ? (
            <hr role="separator" className="mx-2 my-1 border-0 border-t-[0.5px] border-[rgb(var(--separator))]" />
          ) : null}
          <button
            type="button"
            role={checked !== undefined && !it.action ? "menuitemradio" : "menuitem"}
            aria-checked={
              checked !== undefined && !it.action ? checked === it.id : undefined
            }
            onClick={() => onChoose(it.id)}
            className={cn(
              "flex w-full cursor-pointer appearance-none flex-col items-start rounded-[var(--radius-md)] border-0 bg-transparent px-3 py-2.5 text-left",
              "text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))] outline-none",
              "hover:bg-[rgb(var(--tint-soft))] focus:bg-[rgb(var(--tint-soft))]",
            )}
          >
            {it.label}
            {it.line ? (
              <small className="text-phone-footnote leading-4.5 font-normal text-[rgb(var(--text-secondary))]">
                {it.line}
              </small>
            ) : null}
          </button>
        </Fragment>
      ))}
    </div>,
    document.body,
  );
}
