/**
 * DataTable (FS-13, R-48): the approved data table as one kit piece, the
 * React form of the review kit's `EdShell.table`. A table sheet (DT-6) says
 * what fills it; the kit draws the rest the same way on every list:
 *
 * - The toolbar sticks under the bar on phone, iPad and desktop and turns to
 *   glass once stuck (DT-2); the column heads stick under it.
 * - A 44px checkbox column leads every row when the sheet has bulk actions
 *   (D-18, DT-4). The first tick swaps the toolbar for the bulk bar in the
 *   same place. Ticked rows take `tint-soft`; the open row is current,
 *   `background-tertiary` (C-3).
 * - iPad and desktop get the grid (or cards); a phone gets list rows with
 *   three fields, never a table (DT-5).
 * - A phone selects in selection mode (Select, or a long press): the toolbar
 *   stays, the top bar's action becomes Select all / Deselect all and the
 *   dock Done plus the first bulk action (`useSelectionChrome`). The screen
 *   titles itself "3 selected" from its `useListSelection` count.
 * - Search, preset, filters and sort live in the address (`useTableUrlState`).
 * - Keyboard (DT-4): the grid is one tab stop. ↑ ↓ Home End move between
 *   rows, → ← reach the row's own controls, Space ticks, Enter opens,
 *   ⌘A / Ctrl+A ticks every row shown, Esc clears the ticks, then closes the
 *   open row. Shift-click a second box ticks the range.
 * - A polite live region says "3 selected" and "Selection cleared".
 */
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
} from "react";
import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { cn, focusRing, focusRingInset } from "../../utils";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import type { ListSelection } from "../data-table/list-selection";
import { ListState } from "../data-table/states";
import type { ListStateKind } from "../data-table/states-model";
import type { MoreMenuItem } from "../page-kit/MoreMenu";
import { useBeside } from "./Beside";
import { useSelectionChrome } from "./selection-chrome";
import {
  VIRTUAL_FROM,
  scrollContainerOf,
  useVirtualRows,
  virtualPads,
  type VirtualRows,
} from "./virtual";
import { useTableLabels } from "./labels";
import { Tick } from "./parts";
import type { SheetBulkAction, SheetColumn, TableSheet } from "./sheet";
import { BulkBar, TableToolbar, type TableView } from "./Toolbar";
import type { TableUrlState } from "./url-state";

/** A head before `rows[at]` (DT-7): a grade, then its sections; departments; fee groups. */
export interface RowGroup {
  at: number;
  label: string;
  sub?: string;
}

export interface DataTableProps<Row> {
  sheet: TableSheet<Row>;
  /** The rows to show now, already narrowed by the server or the page. */
  rows: readonly Row[];
  url: TableUrlState;
  /** Preset counts by value; `''` is All. They add up (DT-1). */
  counts?: Readonly<Record<string, number>>;
  /** Rows in the whole list, for the count line ("12 of 438 students"). */
  total?: number;
  /** Rows matching the search and filters, when the server pages them. @default rows.length */
  matching?: number;
  /** From `useListSelection` over the same row ids; leave out for no checkbox column. */
  selection?: ListSelection;
  /** The row open in the quick look or the record pane. */
  openId?: string;
  /** A row tap (sheet.rowTap) or Esc (undefined). */
  onOpen?: (row: Row | undefined) => void;
  /** The quick look or record pane is beside the grid: columns marked `besideHidden` step out. Inside `TableBeside` it follows the frame. */
  beside?: boolean;
  /** Phones: the list is in selection mode (Select, or a long press on a row). Pass the same value to `useListSelection({ phone })`. */
  selecting?: boolean;
  /**
   * Phones: enter or leave selection mode. A long press on a row enters it; the page puts "Select"
   * in its top bar where no other action holds that place (DT-4). Leave out for no selection on a phone.
   */
  onSelecting?: (on: boolean) => void;
  groups?: readonly RowGroup[];
  view?: TableView;
  onView?: (view: TableView) => void;
  /** ⋯ More in the toolbar: export and other rare actions. */
  more?: readonly MoreMenuItem[];
  /** Loading, empty, no match, error or no access (`listStateOf`); the toolbar stays. */
  state?: ListStateKind | null;
  onRetry?: () => void;
  grantedBy?: string;
  /** `filtered`: the pressed filters in words ("those invited"). */
  cause?: string;
  /** Draws this in place of the kit's state block, for a page's own words (a refusal it can explain). */
  stateView?: ReactNode;
  /** A table keeps its column head over the state, where the screen draws it there. A phone has no head to keep. */
  headOnState?: boolean;
  /** A sum or note in the bulk bar ("NPR 5,600 still owed"). */
  bulkNote?: (rows: readonly Row[]) => ReactNode;
  /** Sort the rows on the device by the column's `sortValue`. Off when the server sorts. @default true */
  sortOnDevice?: boolean;
  /** Words under the list. */
  foot?: ReactNode;
  /** A line under the toolbar, where the screen draws one; it takes the place of the spoken count. */
  note?: ReactNode;
  /** A list the server pages: called as the end of the drawn rows comes near, to load the next page (FS-15). */
  onEndReached?: () => void;
  /** Words while the next page loads ("Loading more students…"); leave out when nothing is loading. */
  loadingMoreLabel?: string;
  /** Search waits this long after typing. @default 300 */
  searchDebounceMs?: number;
  className?: string;
}

const CONTROLS = "button, a[href], input, select, textarea";
/** The grid width (px) from which a wideOnly fifth column fits without cutting a word. */
const WIDE_GRID = 1100;

// On a selected or open row, faint text takes the secondary colour: tertiary falls below 4.5:1 on those fills.
const LIFT_FAINT = "[--text-tertiary:var(--text-secondary)]";
// The open row's fill is the initials circle's own ground: the circle takes the page's ground and a hairline, or it vanishes.
const OPEN_ROW = "bg-background-tertiary [&_[data-avatar=initials]]:bg-background-secondary [&_[data-avatar=initials]]:shadow-[inset_0_0_0_1px_rgb(var(--separator))]";

/** The grid's nearest box: its wrappers may be `display: contents`, which have no width. */
function boxOf(el: HTMLElement | null) {
  let box = el?.parentElement ?? null;
  while (box && getComputedStyle(box).display === "contents") box = box.parentElement;
  return box;
}

function columnsOf<Row>(
  sheet: TableSheet<Row>,
  beside: boolean,
  wide: boolean,
  touch = beside,
): SheetColumn<Row>[] {
  return [sheet.lead, ...sheet.columns].filter(
    (c) => !(touch && c.besideHidden) && !(c.wideOnly && (beside || !wide)),
  );
}

export function DataTable<Row>({
  sheet,
  rows: given,
  url,
  counts,
  total,
  matching,
  selection,
  openId,
  onOpen,
  beside: besideProp,
  selecting = false,
  onSelecting,
  groups,
  view = "list",
  onView,
  more,
  state,
  onRetry,
  grantedBy,
  cause,
  stateView,
  headOnState,
  bulkNote,
  sortOnDevice = true,
  foot,
  note,
  onEndReached,
  loadingMoreLabel,
  searchDebounceMs = 300,
  className,
}: DataTableProps<Row>) {
  const kitLabels = useTableLabels();
  const labels = useMemo(
    () => (sheet.picked ? { ...kitLabels, selected: sheet.picked } : kitLabels),
    [kitLabels, sheet.picked],
  );
  const breakpoint = useBreakpoint();
  const phone = breakpoint === "phone";
  const besideFrame = useBeside();
  // Inside TableBeside with the card open: the toolbar spans both columns, the rows take the first.
  const inFrame = besideFrame;
  const beside = besideProp ?? besideFrame;
  const narrow = beside || breakpoint === "tablet";
  // The approved Staff attendance month draws its fifth column on the 1180px iPad and the 1440px desktop,
  // where the grid is about 1,130px wide. A 1180-1439px laptop with the sidebar leaves the grid near 940px,
  // too narrow for five, so the fifth column follows the grid's own width there, not only the window's.
  const grid = useRef<HTMLTableElement | null>(null);
  // The grid comes and goes with the view and the first read, so its watchers follow the element.
  const [table, setTable] = useState<HTMLTableElement | null>(null);
  const gridRef = useCallback((el: HTMLTableElement | null) => {
    grid.current = el;
    setTable(el);
  }, []);
  const hasWide = sheet.columns.some((c) => c.wideOnly);
  const [gridWidth, setGridWidth] = useState(0);
  useLayoutEffect(() => {
    const box = boxOf(grid.current);
    if (!hasWide || !box || typeof ResizeObserver === "undefined") return;
    setGridWidth(box.clientWidth);
    const ro = new ResizeObserver(() => setGridWidth(box.clientWidth));
    ro.observe(box);
    return () => ro.disconnect();
  }, [hasWide]);
  const wide = useMediaQuery("(min-width: 1180px)") && (!gridWidth || gridWidth >= WIDE_GRID);
  // An iPad (a coarse pointer at any width) drops the besideHidden column too: the locked student list draws
  // Parent on the desktop only. The wideOnly column still follows the width (Staff attendance month on iPad).
  const coarse = useMediaQuery("(pointer: coarse)");
  const fitting = useMemo(() => columnsOf(sheet, narrow, wide, narrow || coarse), [sheet, narrow, wide, coarse]);
  // The grid never runs past its box (beside a quick look or record pane, or with large text): the last
  // columns fold away until it fits (the record says what they said), and come back when the room grows.
  const [room, setRoom] = useState(0);
  const [fold, setFold] = useState(0);
  const columns = useMemo(
    () =>
      fold
        ? fitting.slice(0, Math.max(1, fitting.length - fold))
        : fitting,
    [fold, fitting],
  );
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const box = boxOf(table);
    if (!table || !box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      setSize(table.scrollWidth);
      setRoom((was) => {
        if (was !== box.clientWidth) setFold(0);
        return box.clientWidth;
      });
    });
    ro.observe(box);
    ro.observe(table);
    return () => ro.disconnect();
  }, [table, beside]);
  useLayoutEffect(() => {
    const box = boxOf(table);
    if (!table || !box || columns.length < 2) return;
    if (table.scrollWidth > box.clientWidth + FOLD_SLACK) setFold((f) => f + 1);
  }, [table, room, size, fold, columns.length]);
  const sort = url.query.sort;

  const rows = useMemo(() => {
    if (!sortOnDevice || !sort || groups?.length) return given;
    const col = columnsOf(sheet, false, true).find((c) => c.sortKey === sort.key);
    if (!col?.sortValue) return given;
    const value = col.sortValue;
    const out = [...given].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      const c =
        typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y));
      return sort.dir === "desc" ? -c : c;
    });
    return out;
  }, [given, sort, sortOnDevice, groups, sheet]);
  const ids = useMemo(() => rows.map(sheet.rowId), [rows, sheet]);

  const hasBulk = (sheet.bulk?.length ?? 0) > 0;
  const phoneSelect = phone && hasBulk && !!selection && !!onSelecting;
  const picking = phoneSelect && selecting;
  const selectable = (!phone || picking) && !!selection?.enabled && hasBulk;
  const count = selectable ? selection!.count : 0;
  const picked = useMemo(
    () =>
      selectable
        ? rows.filter((r) => selection!.isSelected(sheet.rowId(r)))
        : [],
    [selectable, rows, selection, sheet],
  );

  // The live region: "3 selected", then "Selection cleared".
  const [said, setSaid] = useState("");
  const lastCount = useRef(0);
  useEffect(() => {
    if (count === lastCount.current) return;
    const was = lastCount.current;
    lastCount.current = count;
    if (count > 0)
      setSaid(
        selection?.all && total !== undefined
          ? labels.selectedAllExcept(total, total - count)
          : labels.selected(count),
      );
    else if (was > 0) setSaid(labels.cleared);
  }, [count, selection?.all, total, labels]);

  // Shift-click ticks the range from the last box ticked.
  const anchor = useRef<string | null>(null);
  const tick = useCallback(
    (id: string, on: boolean, shift: boolean) => {
      if (!selection) return;
      const from = anchor.current ? ids.indexOf(anchor.current) : -1;
      const to = ids.indexOf(id);
      if (shift && from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from];
        for (const rid of ids.slice(a, b + 1)) selection.toggle(rid, on);
      } else selection.toggle(id, on);
      anchor.current = id;
    },
    [selection, ids],
  );

  const run = (action: SheetBulkAction<Row>) => {
    if (!selection) return;
    action.run(picked, selection.scope);
  };

  // Sticky: the toolbar under the bar (the shell's scroll owner joins it to the bar's glass); the heads under the toolbar.
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const h = `${el.offsetHeight}px`;
      root.current?.style.setProperty("--ef-table-bar-h", h);
      // The quick look and the record pane stick under the toolbar too.
      root.current
        ?.closest<HTMLElement>("[data-table-beside]")
        ?.style.setProperty("--ef-table-bar-h", h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [phone]);

  // Phones: going down, the line slides away under the bar; going up, it comes back. Once it sticks, rows pass
  // under a material, never through bare words. Set from the scroll position itself.
  useEffect(() => {
    const el = bar.current;
    if (!phone || !el) return;
    let sc: HTMLElement | Window = window;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowY;
      if (o === "auto" || o === "scroll") {
        sc = p;
        break;
      }
    }
    const top = () => (sc === window ? window.scrollY : (sc as HTMLElement).scrollTop);
    const edge = () => (sc === window ? 0 : (sc as HTMLElement).getBoundingClientRect().top);
    let last = top();
    let frame = 0;
    const step = () => {
      frame = 0;
      const y = top();
      const dy = y - last;
      const stuck = el.getBoundingClientRect().top - edge() <= parseFloat(getComputedStyle(el).top || "0") + 1;
      if (y < 8 || dy < -6) delete el.dataset.away;
      else if (dy > 4 && stuck && y > 80 && !el.contains(document.activeElement)) el.dataset.away = "";
      if (stuck && y > 2) el.dataset.stuck = "";
      else delete el.dataset.stuck;
      last = y;
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    sc.addEventListener("scroll", on, { passive: true });
    step();
    return () => {
      sc.removeEventListener("scroll", on);
      if (frame) cancelAnimationFrame(frame);
      delete el.dataset.away;
      delete el.dataset.stuck;
    };
  }, [phone]);

  // The grid is one tab stop: the row in focus, and the rows' own controls are reached with →.
  const body = useRef<HTMLTableSectionElement>(null);
  const [active, setActive] = useState(0);
  const activeIndex = Math.min(active, Math.max(0, rows.length - 1));
  // Rows may be out of the page (FS-15): find a row by its index, scroll it in first if need be.
  const virtualRef = useRef<VirtualRows | null>(null);
  const entryOfRow = useRef<number[]>([]);
  const rowEl = (n: number) =>
    body.current?.querySelector<HTMLTableRowElement>(
      `tr[aria-rowindex="${n + 2}"]`,
    ) ?? null;
  const focusRow = (i: number) => {
    const n = Math.max(0, Math.min(rows.length - 1, i));
    setActive(n);
    const el = rowEl(n);
    if (el) {
      el.focus();
      return;
    }
    const v = virtualRef.current;
    if (!v) return;
    v.scrollToIndex(entryOfRow.current[n] ?? n, { align: "auto" });
    requestAnimationFrame(() => requestAnimationFrame(() => rowEl(n)?.focus()));
  };

  const canOpen = sheet.rowTap !== "none" && !!onOpen;
  const open = (row: Row) => {
    if (canOpen) onOpen!(row);
  };

  // While a quick look is open, ↑ ↓ carry it through the rows (FS-14).
  const follow = (i: number) => {
    const next = rows[i];
    if (!next || openId === undefined || sheet.rowTap !== "quick" || !onOpen)
      return;
    if (sheet.rowId(next) !== openId) onOpen(next);
  };

  // The column heads' controls (the page tick, the sorts) are in the grid's one tab stop too: ↑ from the first row.
  const headRow = useRef<HTMLTableRowElement>(null);
  const headControls = () =>
    Array.from(headRow.current?.querySelectorAll<HTMLElement>(CONTROLS) ?? []);
  const onHeadKey = (e: KeyboardEvent<HTMLTableRowElement>) => {
    const controls = headControls();
    const at = controls.indexOf(e.target as HTMLElement);
    if (at < 0) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      controls[
        Math.max(
          0,
          Math.min(controls.length - 1, at + (e.key === "ArrowRight" ? 1 : -1)),
        )
      ]?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      focusRow(activeIndex);
    }
  };

  const onRowKey = (
    e: KeyboardEvent<HTMLTableRowElement>,
    row: Row,
    i: number,
  ) => {
    const tr = e.currentTarget;
    const onRow = e.target === tr;
    const controls = Array.from(tr.querySelectorAll<HTMLElement>(CONTROLS));
    const at = controls.indexOf(e.target as HTMLElement);
    const id = sheet.rowId(row);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && selectable) {
      e.preventDefault();
      selection!.togglePage(true);
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        focusRow(i + 1);
        follow(i + 1);
        return;
      case "ArrowUp":
        e.preventDefault();
        if (i === 0) {
          headControls()[0]?.focus();
          return;
        }
        focusRow(i - 1);
        follow(i - 1);
        return;
      case "Home":
        if (!onRow) return;
        e.preventDefault();
        focusRow(0);
        return;
      case "End":
        if (!onRow) return;
        e.preventDefault();
        focusRow(rows.length - 1);
        return;
      case "ArrowRight":
        if (at < controls.length - 1) {
          e.preventDefault();
          controls[at + 1]?.focus();
        }
        return;
      case "ArrowLeft":
        if (at >= 0) {
          e.preventDefault();
          if (at === 0) tr.focus();
          else controls[at - 1]?.focus();
        }
        return;
      case " ":
        if (!onRow || !selectable) return;
        e.preventDefault();
        tick(id, !selection!.isSelected(id), e.shiftKey);
        return;
      case "Enter":
        if (!onRow) return;
        e.preventDefault();
        open(row);
        return;
      case "Escape":
        if (selectable && count > 0) {
          e.preventDefault();
          selection!.clear();
        } else if (openId !== undefined && onOpen) {
          e.preventDefault();
          onOpen(undefined);
        }
        return;
    }
  };

  const onRowClick = (e: MouseEvent<HTMLElement>, row: Row) => {
    const control = (e.target as HTMLElement).closest(
      CONTROLS + ', label, [role="menu"]',
    );
    if (control && e.currentTarget.contains(control)) return;
    open(row);
  };
  // Drawn rows keep their elements between scroll frames; their handlers read the latest of these.
  const fresh = useRef({ onRowKey, onRowClick, tick, open });
  fresh.current = { onRowKey, onRowClick, tick, open };

  // The count while a preset, a filter or a search narrows the list (DT-3) is spoken, not drawn: the locked
  // lists draw no count line (RULINGS 22:22), and the pressed preset, filter or search text is the way back.
  const shown = matching ?? rows.length;
  const countLine = note ? (
    <p className="mx-1 -mt-1 mb-2 text-phone-footnote leading-5.5 text-text-secondary" aria-live="polite" data-table-note="">
      {note}
    </p>
  ) : url.narrowed && total !== undefined && !state ? (
      <p className="sr-only" aria-live="polite" data-table-count="">
        {labels.countLine(shown, total, sheet.noun)}
      </p>
    ) : null;

  const pageState = selectable ? selection!.page : "none";
  const headTick = selectable ? (
    <Tick
      checked={pageState === "all"}
      mixed={pageState === "some"}
      label={labels.selectShown(rows.length)}
      tabIndex={-1}
      onChange={(on) => selection!.togglePage(on)}
    />
  ) : null;

  // A long press enters selection mode with its row ticked, once the phone selects.
  const pendingPick = useRef<string | null>(null);
  useEffect(() => {
    if (!picking || !selection?.enabled || !pendingPick.current) return;
    selection.toggle(pendingPick.current, true);
    pendingPick.current = null;
  }, [picking, selection]);
  const primaryBulk = sheet.bulk?.find((b) => b.primary) ?? sheet.bulk?.[0];
  const leave = useCallback(() => {
    selection?.clear();
    onSelecting?.(false);
  }, [selection, onSelecting]);
  const shownForAll = matching ?? total ?? rows.length;
  useSelectionChrome(
    picking
      ? {
          title: labels.selected(count),
          bar:
            count < shownForAll
              ? {
                  label: labels.selectAll(shownForAll),
                  onPress: () => selection!.selectAll(),
                }
              : {
                  label: labels.deselectAll,
                  onPress: () => selection!.clear(),
                },
          done: { label: labels.done, onPress: leave },
          action: primaryBulk
            ? {
                label: primaryBulk.label(count),
                enabled: count > 0 && !primaryBulk.disabledReason?.(picked),
                onPress: () => run(primaryBulk),
              }
            : undefined,
        }
      : null,
  );

  const toolbar = (
    <>
      <div
        ref={bar}
        data-table-toolbar=""
        role={phone ? "toolbar" : undefined}
        aria-label={phone ? sheet.label : undefined}
        className={cn(
          "sticky top-[var(--ef-table-top,var(--ef-bar-h,0px))] z-[4] flex items-center gap-2",
          phone
            ? "isolate -mx-4 mb-2 min-h-12 flex-nowrap px-4 py-1.5 opacity-100 transition-[transform,opacity] duration-[var(--duration-base),var(--duration-fast)] ease-out motion-reduce:transition-none data-[away]:pointer-events-none data-[away]:-translate-y-[calc(100%+4px)] data-[away]:opacity-0 data-[stuck]:before:pointer-events-none data-[stuck]:before:absolute data-[stuck]:before:inset-x-0 data-[stuck]:before:-bottom-4 data-[stuck]:before:top-0 data-[stuck]:before:-z-10 data-[stuck]:before:bg-[color-mix(in_srgb,rgb(var(--background-primary))_74%,transparent)] data-[stuck]:before:backdrop-blur-[18px] data-[stuck]:before:backdrop-saturate-[1.7] data-[stuck]:before:content-[''] data-[stuck]:before:[mask-image:linear-gradient(to_bottom,rgb(var(--text-primary))_calc(100%-16px),transparent)] [@media(prefers-reduced-transparency:reduce)]:data-[stuck]:before:bg-background-primary [@media(prefers-reduced-transparency:reduce)]:data-[stuck]:before:backdrop-blur-none"
            : "@container/tb mb-3 min-h-15 flex-wrap py-2.5",
          inFrame && "col-span-full",
        )}
      >
        {selectable && count > 0 && !picking ? (
          <div
            role="group"
            aria-label={labels.selected(count)}
            className="flex min-h-9 w-full items-center gap-3"
          >
            <BulkBar
              actions={sheet.bulk!}
              rows={picked}
              count={count}
              allExcept={
                selection!.all && total !== undefined
                  ? { total, except: total - count }
                  : undefined
              }
              offerAll={selection!.offerAll ? (matching ?? total) : undefined}
              onSelectAll={selection!.selectAll}
              onClear={selection!.clear}
              onRun={run}
              labels={labels}
              note={bulkNote?.(picked)}
            />
          </div>
        ) : (
          <TableToolbar
            sheet={sheet}
            url={url}
            labels={labels}
            phone={phone}
            counts={counts}
            view={view}
            onView={onView}
            more={more}
            debounceMs={searchDebounceMs}
            matching={matching}
            shown={shown}
          />
        )}
      </div>
    </>
  );

  const live = (
    <p className="sr-only" aria-live="polite" role="status">
      {said}
    </p>
  );

  // What the list draws, in order: group heads and rows (cards: heads and rows of cards).
  const mode: "grid" | "cards" | "phone" = phone
    ? "phone"
    : view === "cards" && sheet.card
      ? "cards"
      : "grid";
  const list = useRef<HTMLElement | null>(null);
  const [cols, setCols] = useState(1);
  useLayoutEffect(() => {
    const el = list.current;
    if (mode !== "cards" || !el || typeof ResizeObserver === "undefined")
      return;
    const fit = () =>
      setCols(
        Math.max(
          1,
          Math.floor((el.clientWidth + CARD_GAP) / (CARD_MIN + CARD_GAP)),
        ),
      );
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);
  const entries = useMemo(
    () => entriesOf(rows, groups, mode === "cards" ? cols : 0),
    [rows, groups, mode, cols],
  );
  entryOfRow.current = useMemo(() => {
    const out: number[] = [];
    entries.forEach((e, k) => {
      if (e.kind === "row") out[e.i] = k;
    });
    return out;
  }, [entries]);
  // The rows near the screen are drawn by <Drawn>, so a scroll re-renders the rows, not the toolbar and the rest.
  const drawnProps: DrawnProps<Row> = {
    entries,
    mode,
    anchor: list,
    enabled: !state && rows.length >= VIRTUAL_FROM,
    handle: virtualRef,
    activeIndex,
    // The rows' own controls leave the tab order, once per drawn set of rows.
    onDrawn: () =>
      body.current
        ?.querySelectorAll<HTMLElement>(
          CONTROLS.split(", ")
            .map((c) => `tr ${c}`)
            .join(", "),
        )
        .forEach((el) => el.setAttribute("tabindex", "-1")),
    redrawOn: `${rows.length}:${columns.length}`,
  };

  // A list the server pages loads the next page as its end comes near: watched in the list's own scroller.
  const end = useRef<HTMLDivElement>(null);
  const reachEnd = useRef(onEndReached);
  reachEnd.current = onEndReached;
  const pagesOnEnd = !!onEndReached;
  useEffect(() => {
    const el = end.current;
    if (!el || !pagesOnEnd || typeof IntersectionObserver === "undefined")
      return;
    const io = new IntersectionObserver(
      (seen) => {
        if (seen.some((x) => x.isIntersecting)) reachEnd.current?.();
      },
      { root: scrollContainerOf(el), rootMargin: "0px 0px 800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [pagesOnEnd, rows.length]);
  const endMark = onEndReached ? (
    <div ref={end} aria-hidden="true" className="h-px" data-table-end="" />
  ) : null;
  const loadingMore = loadingMoreLabel ? (
    <p
      role="status"
      className="mx-4 mt-2 text-phone-footnote leading-4.5 text-text-secondary"
    >
      {loadingMoreLabel}
    </p>
  ) : null;

  if (state) {
    return (
      <div
        ref={root}
        className={cn(inFrame ? "contents" : "flex flex-col", className)}
        data-table={sheet.id}
      >
        {toolbar}
        <Rows wrap={inFrame}>
          {live}
          {headOnState && !phone && (
            <table aria-label={sheet.label} className="mb-2 w-full border-separate border-spacing-0 rounded-xl bg-background-secondary text-sm">
              <thead>
                <tr>
                  {selectable && (
                    <th scope="col" className={cn(HEAD, STILL_HEAD, "w-11 pe-0")}>
                      {headTick}
                    </th>
                  )}
                  {columns.map((c) => (
                    <th key={c.id} scope="col" className={cn(HEAD, STILL_HEAD, c.align === "end" && "text-end")}>
                      {c.label}
                    </th>
                  ))}
                  {sheet.action && (
                    <th scope="col" className={cn(HEAD, STILL_HEAD, "w-px")}>
                      <span className="sr-only">{sheet.action.label}</span>
                    </th>
                  )}
                </tr>
              </thead>
            </table>
          )}
          {stateView ?? (
            <ListState
              state={state}
              list={sheet.noun}
              layout={
                phone ? "phone" : breakpoint === "tablet" ? "tablet" : "desktop"
              }
              search={url.query.q}
              onClearSearch={() => url.set({ q: undefined })}
              onShowAll={url.clear}
              onRetry={onRetry}
              grantedBy={grantedBy}
              cause={cause}
            />
          )}
        </Rows>
      </div>
    );
  }

  const footLine = foot ? (
    <p className="mx-4 mt-1.5 text-xs text-text-tertiary">{foot}</p>
  ) : null;

  if (phone) {
    return (
      <div
        ref={root}
        className={cn(inFrame ? "contents" : "flex flex-col", className)}
        data-table={sheet.id}
      >
        {toolbar}
        <Rows wrap={inFrame}>
          {countLine}
          {live}
          <Drawn {...drawnProps}>
            {(d) => (
              <PhoneRows
                sheet={sheet}
                rows={rows}
                groups={groups}
                openId={openId}
                onOpen={canOpen ? open : undefined}
                picking={picking}
                isPicked={(id) => picking && selection!.isSelected(id)}
                onPick={(id) => {
                  if (picking)
                    selection!.toggle(id, !selection!.isSelected(id));
                  else {
                    pendingPick.current = id;
                    onSelecting?.(true);
                  }
                }}
                canPick={phoneSelect}
                selectLabel={labels.selectRow}
                flat={
                  d.virtual
                    ? {
                        entries,
                        drawn: d.drawn,
                        pads: d.pads,
                        measure: d.measure,
                      }
                    : undefined
                }
                listRef={(el) => {
                  list.current = el;
                }}
              />
            )}
          </Drawn>
          {loadingMore}
          {endMark}
          {footLine}
        </Rows>
      </div>
    );
  }

  if (view === "cards" && sheet.card) {
    const card = sheet.card;
    return (
      <div
        ref={root}
        className={cn(inFrame ? "contents" : "flex flex-col", className)}
        data-table={sheet.id}
      >
        {toolbar}
        <Rows wrap={inFrame}>
          {countLine}
          {live}
          <Drawn {...drawnProps}>
            {({ drawn, pads, measure }) => (
              <ul
                ref={(el) => {
                  list.current = el;
                }}
                aria-label={sheet.label}
                className="m-0 flex list-none flex-col p-0"
              >
                {pads.before > 0 && (
                  <li
                    role="none"
                    aria-hidden="true"
                    style={{ height: pads.before }}
                  />
                )}
                {drawn.map(({ e, k }) => {
                  if (e.kind === "group")
                    return (
                      <li
                        key={`g-${e.g.at}-${e.g.label}`}
                        data-index={k}
                        ref={measure}
                        className="mx-1 mb-1.5 pt-3.5 text-phone-footnote font-semibold leading-4.5 text-text-primary first:pt-0"
                      >
                        <GroupLabel g={e.g} />
                      </li>
                    );
                  if (e.kind !== "cards") return null;
                  const ids = e.items.map(({ row }) => sheet.rowId(row));
                  const picks = selectable
                    ? ids
                        .map((id) => (selection!.isSelected(id) ? 1 : 0))
                        .join("")
                    : "";
                  return (
                    <Keep
                      key={`r-${e.items[0]!.i}`}
                      deps={[
                        e,
                        k,
                        cols,
                        picks,
                        openId && ids.includes(openId) ? openId : "",
                        count > 0,
                        selectable,
                        canOpen,
                        measure,
                        labels,
                        card,
                      ]}
                      draw={() => (
                        <li
                          role="none"
                          data-index={k}
                          ref={measure}
                          className="pb-3"
                        >
                          <div
                            role="none"
                            className="grid gap-3"
                            style={{
                              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                            }}
                          >
                            {e.items.map(({ row }) => {
                              const id = sheet.rowId(row);
                              const on =
                                selectable && selection!.isSelected(id);
                              return (
                                <div
                                  key={id}
                                  role="listitem"
                                  data-row-id={id}
                                  onClick={(ev) =>
                                    fresh.current.onRowClick(ev, row)
                                  }
                                  className={cn(
                                    "group relative flex min-h-28 cursor-pointer flex-col gap-3 rounded-xl px-4 py-3.5 shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]",
                                    (on || openId === id) && LIFT_FAINT,
                                    on
                                      ? "bg-tint-soft"
                                      : openId === id
                                        ? OPEN_ROW
                                        : "bg-background-secondary hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]",
                                  )}
                                >
                                  {canOpen ? (
                                    <button
                                      type="button"
                                      onClick={() => fresh.current.open(row)}
                                      aria-label={sheet.lead.name(row)}
                                      className={cn(
                                        "absolute inset-0 rounded-xl",
                                        focusRingInset,
                                      )}
                                    />
                                  ) : null}
                                  {selectable && (
                                    <span
                                      className={cn(
                                        "absolute right-3 top-3 z-[2] transition-opacity",
                                        count > 0 || on
                                          ? "opacity-100"
                                          : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                                      )}
                                    >
                                      <Tick
                                        checked={on}
                                        label={labels.selectRow(
                                          sheet.lead.name(row),
                                        )}
                                        onChange={(v, shift) =>
                                          fresh.current.tick(id, v, shift)
                                        }
                                      />
                                    </span>
                                  )}
                                  <span className="pointer-events-none relative flex min-w-0 items-center gap-2.5 pe-7">
                                    {card.who(row)}
                                  </span>
                                  {card.foot && (
                                    <span className="pointer-events-none relative mt-auto flex flex-wrap items-center justify-between gap-2 text-phone-footnote leading-4.5">
                                      {card.foot(row)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </li>
                      )}
                    />
                  );
                })}
                {pads.after > 0 && (
                  <li
                    role="none"
                    aria-hidden="true"
                    style={{ height: pads.after }}
                  />
                )}
              </ul>
            )}
          </Drawn>
          {loadingMore}
          {endMark}
          {footLine}
        </Rows>
      </div>
    );
  }

  const action = sheet.action;
  const ncol = columns.length + (selectable ? 1 : 0) + (action ? 1 : 0);
  return (
    <div
      ref={root}
      className={cn(inFrame ? "contents" : "flex flex-col", className)}
      data-table={sheet.id}
    >
      {toolbar}
      <Rows wrap={inFrame}>
        {countLine}
        {live}
        <table
          ref={gridRef}
          role="grid"
          aria-label={sheet.label}
          aria-multiselectable={selectable || undefined}
          aria-rowcount={(total ?? rows.length) + 1}
          className="w-full border-separate border-spacing-0 rounded-xl bg-background-secondary text-sm"
        >
          <thead>
            <tr ref={headRow} onKeyDown={onHeadKey}>
              {selectable && (
                <th scope="col" className={cn(HEAD, "w-11 pe-0")}>
                  {headTick}
                </th>
              )}
              {columns.map((c) => {
                const dir = sort?.key === c.sortKey ? sort?.dir : undefined;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={
                      c.sortKey
                        ? dir === "asc"
                          ? "ascending"
                          : dir === "desc"
                            ? "descending"
                            : "none"
                        : undefined
                    }
                    className={cn(HEAD, c.align === "end" && "text-end")}
                  >
                    {c.sortKey ? (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => url.cycleSort(c.sortKey!)}
                        className={cn(
                          "-my-1 inline-flex min-h-6 items-center gap-1 rounded",
                          focusRing,
                        )}
                      >
                        {c.label}
                        {dir === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : dir === "desc" ? (
                          <ArrowDown
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
              {action && (
                <th scope="col" className={cn(HEAD, "w-px")}>
                  <span className="sr-only">{action.label}</span>
                </th>
              )}
            </tr>
          </thead>
          <Drawn {...drawnProps}>
            {({ drawn, pads, measure, tabRow }) => (
              <tbody
                ref={(el) => {
                  body.current = el;
                  list.current = el;
                }}
              >
                {pads.before > 0 && <Spacer h={pads.before} cols={ncol} />}
                {drawn.map(({ e, k }) => {
                  if (e.kind === "group")
                    return (
                      <tr
                        key={`g-${e.g.at}-${e.g.label}`}
                        data-index={k}
                        ref={measure}
                      >
                        <th
                          colSpan={ncol}
                          scope="rowgroup"
                          className={cn(
                            "sticky top-[calc(var(--ef-table-top,var(--ef-bar-h,0px))+var(--ef-table-bar-h,60px)+39px)] z-[1] border-b border-separator bg-background-secondary px-3 pb-1.5 text-start text-phone-footnote font-semibold leading-4.5 text-text-primary",
                            e.g.at === 0 ? "pt-2.5" : "pt-4",
                          )}
                        >
                          <GroupLabel g={e.g} />
                        </th>
                      </tr>
                    );
                  if (e.kind !== "row") return null;
                  const { row, i } = e;
                  const id = sheet.rowId(row);
                  const on = selectable && selection!.isSelected(id);
                  const current = openId === id;
                  const tabbable = i === tabRow;
                  return (
                    <Keep
                      key={id}
                      deps={[
                        row,
                        i,
                        k,
                        on,
                        current,
                        tabbable,
                        selectable,
                        columns,
                        action,
                        canOpen,
                        measure,
                        labels,
                      ]}
                      draw={() => (
                        <tr
                          data-row-id={id}
                          data-index={k}
                          ref={measure}
                          aria-rowindex={i + 2}
                          aria-selected={selectable ? on : undefined}
                          aria-current={current ? "true" : undefined}
                          tabIndex={tabbable ? 0 : -1}
                          onFocus={(ev) =>
                            ev.target === ev.currentTarget && setActive(i)
                          }
                          onKeyDown={(ev) => fresh.current.onRowKey(ev, row, i)}
                          onClick={(ev) => fresh.current.onRowClick(ev, row)}
                          className={cn(
                            "outline-none transition-colors duration-100 focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--border-focus))]",
                            canOpen && "cursor-pointer",
                            (on || current) && LIFT_FAINT,
                            on
                              ? "bg-tint-soft"
                              : current
                                ? OPEN_ROW
                                : "hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]",
                          )}
                        >
                          {selectable && (
                            <td className={cn(CELL, "w-11 pe-0")}>
                              <Tick
                                checked={on}
                                label={labels.selectRow(sheet.lead.name(row))}
                                tabIndex={-1}
                                onChange={(v, shift) =>
                                  fresh.current.tick(id, v, shift)
                                }
                              />
                            </td>
                          )}
                          {columns.map((c, ci) => (
                            <td
                              key={c.id}
                              className={cn(
                                CELL,
                                c.align === "end" && "text-end",
                                c.quiet &&
                                  "whitespace-nowrap text-text-secondary",
                                ci === 0 && on && "[&_b]:text-tint-ink",
                              )}
                            >
                              {c.cell(row)}
                            </td>
                          ))}
                          {action && (
                            <td
                              className={cn(CELL, "whitespace-nowrap text-end")}
                            >
                              {action.cell(row)}
                            </td>
                          )}
                        </tr>
                      )}
                    />
                  );
                })}
                {pads.after > 0 && <Spacer h={pads.after} cols={ncol} />}
              </tbody>
            )}
          </Drawn>
        </table>
        {loadingMore}
        {endMark}
        {footLine}
      </Rows>
    </div>
  );
}

const CARD_MIN = 232;
const CARD_GAP = 12;

type Entry<Row> =
  | { kind: "group"; g: RowGroup }
  | { kind: "row"; row: Row; i: number }
  | { kind: "cards"; items: { row: Row; i: number }[] };

/** Rows with their group heads before them; for cards, rows of `cols` cards. */
function entriesOf<Row>(
  rows: readonly Row[],
  groups: readonly RowGroup[] | undefined,
  cols: number,
): Entry<Row>[] {
  const heads = [...(groups ?? [])].sort((a, b) => a.at - b.at);
  const out: Entry<Row>[] = [];
  let h = 0;
  let pack: { row: Row; i: number }[] = [];
  const flush = () => {
    if (pack.length) out.push({ kind: "cards", items: pack });
    pack = [];
  };
  rows.forEach((row, i) => {
    while (h < heads.length && heads[h]!.at === i) {
      flush();
      out.push({ kind: "group", g: heads[h++]! });
    }
    if (cols > 0) {
      pack.push({ row, i });
      if (pack.length === cols) flush();
    } else out.push({ kind: "row", row, i });
  });
  flush();
  return out;
}

/** First guesses, measured once drawn: 60px rows, 124px rows of cards (with their gap), 40px heads. */
function estimateOf<Row>(
  e: Entry<Row> | undefined,
  mode: "grid" | "cards" | "phone",
): number {
  if (!e) return 60;
  if (e.kind === "group") return mode === "phone" ? 36 : 40;
  if (e.kind === "cards") return 124;
  return mode === "phone" ? 56 : 60;
}

interface DrawnProps<Row> {
  entries: Entry<Row>[];
  mode: "grid" | "cards" | "phone";
  anchor: RefObject<HTMLElement | null>;
  enabled: boolean;
  /** Where the table finds the virtualizer, to scroll a row in before focusing it. */
  handle: MutableRefObject<VirtualRows | null>;
  activeIndex: number;
  onDrawn: () => void;
  /** Changes when the drawn rows' contents change without the range changing. */
  redrawOn: string;
}

interface DrawnView<Row> {
  drawn: { e: Entry<Row>; k: number }[];
  pads: { before: number; after: number };
  measure?: (el: Element | null) => void;
  /** The row that holds the grid's one tab stop: the active one if drawn, else the first drawn. */
  tabRow: number;
  virtual: boolean;
}

/** Owns the virtualizer, so the re-render a scroll causes stays inside the rows. */
function Drawn<Row>({
  entries,
  mode,
  anchor,
  enabled,
  handle,
  activeIndex,
  onDrawn,
  redrawOn,
  children,
}: DrawnProps<Row> & { children: (view: DrawnView<Row>) => ReactNode }) {
  const virtual = useVirtualRows({
    count: entries.length,
    estimate: (k) => estimateOf(entries[k], mode),
    anchor,
    enabled,
    layout: mode,
  });
  handle.current = virtual;
  const drawn = virtual
    ? virtual
        .getVirtualItems()
        .map((it) => ({ e: entries[it.index]!, k: it.index }))
    : entries.map((e, k) => ({ e, k }));
  const pads = virtual ? virtualPads(virtual) : { before: 0, after: 0 };
  const drawnRows = drawn.flatMap(({ e }) => (e.kind === "row" ? [e.i] : []));
  const tabRow = drawnRows.includes(activeIndex)
    ? activeIndex
    : (drawnRows[0] ?? activeIndex);
  const done = useRef(onDrawn);
  done.current = onDrawn;
  const key = `${drawnRows[0]}:${drawnRows[drawnRows.length - 1]}:${mode}:${redrawOn}`;
  useLayoutEffect(() => done.current(), [key, entries]);
  return (
    <>
      {children({
        drawn,
        pads,
        measure: virtual?.measureElement,
        tabRow,
        virtual: !!virtual,
      })}
    </>
  );
}

/**
 * A drawn row that renders again only when what it shows changes (`deps`),
 * so a scroll that brings one row in does not rebuild the thirty already
 * there. Its handlers read the table's latest state through a ref.
 */
const Keep = memo(
  function Keep({ draw }: { draw: () => ReactNode; deps: readonly unknown[] }) {
    return <>{draw()}</>;
  },
  (a, b) =>
    a.deps.length === b.deps.length &&
    a.deps.every((d, i) => Object.is(d, b.deps[i])),
);

/** The room the rows out of the page would take, so the scrollbar stays true. */
function Spacer({ h, cols }: { h: number; cols: number }) {
  return (
    <tr aria-hidden="true" data-table-spacer="">
      <td
        colSpan={cols}
        className="border-0 p-0"
        // allow-presentation-style: height is the measured room of rows out of the page
        style={{ height: h }}
      />
    </tr>
  );
}

const HEAD =
  "sticky top-[calc(var(--ef-table-top,var(--ef-bar-h,0px))+var(--ef-table-bar-h,60px))] z-[2] border-b border-separator bg-background-secondary px-3 py-2.5 text-start text-phone-footnote font-semibold leading-4.5 text-text-secondary first:rounded-ss-xl last:rounded-se-xl";
/** A head with no rows under it neither sticks nor draws a rule, and rounds all round. */
const STILL_HEAD = "static border-b-0 first:rounded-es-xl last:rounded-ee-xl";
const CELL =
  "border-b border-separator px-3 py-2 align-middle leading-5 [tr:last-child>&]:border-b-0";

/** Inside TableBeside the rows sit in the first column, under the full-width toolbar. */
function GroupLabel({ g }: { g: { label: string; sub?: string } }) {
  return (
    <>
      {g.label}
      {g.sub && (
        <span className="ms-1.5 font-normal text-text-secondary">{g.sub}</span>
      )}
    </>
  );
}

function Rows({ wrap, children }: { wrap: boolean; children: ReactNode }) {
  return <div className={wrap ? "min-w-0" : "contents"}>{children}</div>;
}

const HOLD_MS = 500;

// The drawn grid runs a few px into the 16px gap beside it before a column is given up (Staff: 734 in 728).
const FOLD_SLACK = 8;

function PhoneRows<Row>({
  sheet,
  rows,
  groups,
  openId,
  onOpen,
  picking,
  isPicked,
  onPick,
  canPick,
  selectLabel,
  flat,
  listRef,
}: {
  sheet: TableSheet<Row>;
  rows: readonly Row[];
  groups?: readonly RowGroup[];
  openId?: string;
  onOpen?: (row: Row) => void;
  /** Selection mode: a tap ticks the row. */
  picking: boolean;
  isPicked: (id: string) => boolean;
  onPick: (id: string) => void;
  /** A long press enters selection mode. */
  canPick: boolean;
  selectLabel: (name: string) => string;
  /** A long list (FS-15): one flat list of heads and rows, only those near the screen drawn. */
  flat?: {
    entries: Entry<Row>[];
    drawn: { e: Entry<Row>; k: number }[];
    pads: { before: number; after: number };
    measure?: (el: Element | null) => void;
  };
  /** The list's own element, where the virtual rows measure from. */
  listRef: (el: HTMLElement | null) => void;
}) {
  const p = sheet.phone;
  const sorted = [...(groups ?? [])].sort((a, b) => a.at - b.at);
  const cuts = sorted.length
    ? [...(sorted[0]!.at > 0 ? [{ at: 0, label: "" }] : []), ...sorted]
    : [{ at: 0, label: "" }];
  // Press and hold (500ms) ticks the row; the click that ends the press does nothing more.
  const hold = useRef<{
    timer: ReturnType<typeof setTimeout>;
    fired: boolean;
  } | null>(null);
  // Drawn rows keep their elements between scroll frames; their handlers read the latest of these.
  const live = useRef({ onPick, onOpen });
  live.current = { onPick, onOpen };
  const press = (id: string) => {
    // A new press forgets the last hold: its own click may never have landed (the row redrew as a checkbox).
    hold.current = null;
    if (!canPick || picking) return;
    const h = {
      fired: false,
      timer: setTimeout(() => {
        h.fired = true;
        live.current.onPick(id);
      }, HOLD_MS),
    };
    hold.current = h;
  };
  const release = () => {
    if (hold.current) clearTimeout(hold.current.timer);
  };
  useEffect(() => release, []);
  const renderRow = (
    row: Row,
    Item: "li" | "div",
    item: Record<string, unknown> = {},
  ) => {
    const id = sheet.rowId(row);
    const on = isPicked(id);
    const inner = (
      <>
        {picking && (
          <span
            aria-hidden="true"
            className={cn(
              "grid h-5 w-5 flex-none place-items-center rounded-md border-[1.5px] transition-colors duration-150 ease-out",
              on
                ? "border-tint bg-tint text-on-tint"
                : "border-text-tertiary bg-background-secondary",
            )}
          >
            {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
          </span>
        )}
        {p.face?.(row)}
        {/* With large text the words take the row's width under the face, and the figure drops under the name. */}
        <span className="flex min-w-0 flex-[1_1_7em] flex-wrap items-center justify-between gap-x-3 text-base">
          <span className="min-w-0 flex-[1_1_7em]" data-clarity-mask="true">
            <span
              className={cn(
                "block break-words text-base font-medium leading-5.5",
                on ? "text-tint-ink" : "text-text-primary",
              )}
            >
              {p.title(row)}
            </span>
            {p.sub && (
              <span className="block break-words text-phone-footnote leading-4.5 text-text-secondary">
                {p.sub(row)}
              </span>
            )}
          </span>
          {p.value && (
            <span className="ms-auto flex min-w-0 max-w-full justify-end text-end text-phone-footnote leading-4.5 text-text-secondary [&>*]:min-w-0 [&>[data-tone]]:leading-5.5">
              {p.value(row)}
            </span>
          )}
        </span>
      </>
    );
    const cls = cn(
      "flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-start transition-colors duration-100",
      on && "bg-tint-soft",
      on && LIFT_FAINT,
    );
    const pressable = canPick
      ? {
          onPointerDown: () => press(id),
          onPointerUp: release,
          onPointerLeave: release,
          onPointerCancel: release,
          onContextMenu: (e: MouseEvent<HTMLElement>) => {
            if (!picking) e.preventDefault();
          },
        }
      : {};
    const tap = () => {
      if (hold.current?.fired) {
        hold.current = null;
        return;
      }
      if (picking) live.current.onPick(id);
      else live.current.onOpen?.(row);
    };
    const rowClass = cn(
      cls,
      "select-none [-webkit-touch-callout:none] active:bg-background-tertiary",
      focusRingInset,
    );
    const href = onOpen ? p.href?.(row) : undefined;
    // A control of its own, never inside the row's link.
    const act = !picking && sheet.action?.onPhone ? sheet.action.cell(row) : null;
    return (
      <Item key={id} data-row-id={id} {...item} {...(act ? { className: cn(item.className as string | undefined, "flex items-center [&>:first-child]:min-w-0 [&>:first-child]:flex-1") } : {})}>
        {picking ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={selectLabel(sheet.lead.name(row))}
            onPointerDown={() => press(id)}
            onClick={tap}
            className={cn(cls, "select-none", focusRingInset)}
          >
            {inner}
          </button>
        ) : href ? (
          <a
            href={href}
            draggable={false}
            onClick={(e) => {
              // A new tab or window is the browser's; the tap that ends a hold opens nothing.
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              tap();
            }}
            {...pressable}
            className={cn(rowClass, "no-underline")}
          >
            {inner}
          </a>
        ) : onOpen || canPick ? (
          <button type="button" onClick={tap} {...pressable} className={rowClass}>
            {inner}
          </button>
        ) : (
          <div className={cls}>{inner}</div>
        )}
        {act && <span className="flex-none pe-4">{act}</span>}
      </Item>
    );
  };
  if (flat) {
    const { entries, drawn, pads, measure } = flat;
    const isRow = (k: number) => entries[k]?.kind === "row";
    return (
      <div ref={listRef} role="list" aria-label={sheet.label} className="mb-3">
        {pads.before > 0 && (
          <div aria-hidden="true" style={{ height: pads.before }} />
        )}
        {drawn.map(({ e, k }) => {
          if (e.kind === "group")
            return (
              <div
                key={`g-${e.g.at}-${e.g.label}`}
                role="listitem"
                data-index={k}
                ref={measure}
              >
                <h3
                  className={cn(
                    "mx-1 mb-1.5 text-phone-footnote font-semibold leading-4.5 text-text-primary",
                    k === 0 ? "mt-1.5" : "mt-3.5",
                  )}
                >
                  <GroupLabel g={e.g} />
                </h3>
              </div>
            );
          if (e.kind !== "row") return null;
          const first = !isRow(k - 1);
          const last = !isRow(k + 1);
          const id = sheet.rowId(e.row);
          return (
            <Keep
              key={id}
              deps={[
                e.row,
                k,
                first,
                last,
                picking,
                isPicked(id),
                openId === id,
                canPick,
                measure,
                sheet,
              ]}
              draw={() =>
                renderRow(e.row, "div", {
                  role: "listitem",
                  "data-index": k,
                  ref: measure,
                  className: cn(
                    "overflow-hidden bg-background-secondary",
                    first && "rounded-t-xl",
                    last && "mb-3 rounded-b-xl",
                  ),
                })
              }
            />
          );
        })}
        {pads.after > 0 && (
          <div aria-hidden="true" style={{ height: pads.after }} />
        )}
      </div>
    );
  }
  return (
    <div ref={listRef}>
      {cuts.map((g, k) => {
        const end = k + 1 < cuts.length ? cuts[k + 1]!.at : rows.length;
        const part = rows.slice(g.at, end);
        return (
          <section
            key={`${g.at}-${g.label}`}
            aria-label={g.label || undefined}
            className="mb-3"
          >
            {g.label && (
              <h3
                className={cn(
                  "mx-1 mb-1.5 text-phone-footnote font-semibold leading-4.5 text-text-primary",
                  // The frame's 14px top margin collapses with the line's 8px; here they add, so the first label takes 6.
                  k === 0 ? "mt-1.5" : "mt-3.5",
                )}
              >
                <GroupLabel g={g} />
              </h3>
            )}
            <ul
              aria-label={g.label || sheet.label}
              className="overflow-hidden rounded-xl bg-background-secondary"
            >
              {part.map((row) => renderRow(row, "li"))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
