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
 * - Search, preset, filters and sort live in the address (`useTableUrlState`).
 * - Keyboard (DT-4): the grid is one tab stop. ↑ ↓ Home End move between
 *   rows, → ← reach the row's own controls, Space ticks, Enter opens,
 *   ⌘A / Ctrl+A ticks every row shown, Esc clears the ticks, then closes the
 *   open row. Shift-click a second box ticks the range.
 * - A polite live region says "3 selected" and "Selection cleared".
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { cn, focusRing, focusRingInset } from "../../utils";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import type { ListSelection } from "../data-table/list-selection";
import { ListState } from "../data-table/states";
import type { ListStateKind } from "../data-table/states-model";
import type { MoreMenuItem } from "../page-kit/MoreMenu";
import { useBeside } from "./Beside";
import { useSelectionChrome } from "./selection-chrome";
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
  /** A sum or note in the bulk bar ("NPR 5,600 still owed"). */
  bulkNote?: (rows: readonly Row[]) => ReactNode;
  /** Sort the rows on the device by the column's `sortValue`. Off when the server sorts. @default true */
  sortOnDevice?: boolean;
  /** Words under the list. */
  foot?: ReactNode;
  /** Search waits this long after typing. @default 300 */
  searchDebounceMs?: number;
  className?: string;
}

const CONTROLS = "button, a[href], input, select, textarea";

function columnsOf<Row>(
  sheet: TableSheet<Row>,
  beside: boolean,
): SheetColumn<Row>[] {
  return [sheet.lead, ...sheet.columns].filter(
    (c) => !(beside && c.besideHidden),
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
  bulkNote,
  sortOnDevice = true,
  foot,
  searchDebounceMs = 300,
  className,
}: DataTableProps<Row>) {
  const labels = useTableLabels();
  const breakpoint = useBreakpoint();
  const phone = breakpoint === "phone";
  const besideFrame = useBeside();
  // Inside TableBeside with the card open: the toolbar spans both columns, the rows take the first.
  const inFrame = besideFrame;
  const beside = besideProp ?? besideFrame;
  const fitting = columnsOf(sheet, beside || breakpoint === "tablet");
  // Beside a quick look or record pane the grid never runs under the side: the last columns fold away
  // until it fits (the side shows what they said), and come back when the room grows.
  const grid = useRef<HTMLTableElement>(null);
  const [room, setRoom] = useState(0);
  const [fold, setFold] = useState(0);
  const columns = beside && fold ? fitting.slice(0, Math.max(1, fitting.length - fold)) : fitting;
  useLayoutEffect(() => {
    const box = grid.current?.parentElement;
    if (!beside || !box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      setRoom(box.clientWidth);
      setFold(0);
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [beside]);
  useLayoutEffect(() => {
    const t = grid.current;
    if (!beside || !t?.parentElement || columns.length < 2) return;
    if (t.scrollWidth > t.parentElement.clientWidth + 1) setFold((f) => f + 1);
  }, [beside, room, fold, columns.length]);
  const sort = url.query.sort;

  const rows = useMemo(() => {
    if (!sortOnDevice || !sort || groups?.length) return given;
    const col = columnsOf(sheet, false).find((c) => c.sortKey === sort.key);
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
  const selectable =
    (!phone || picking) && !!selection?.enabled && hasBulk;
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

  // The grid is one tab stop: the row in focus, and the rows' own controls are reached with →.
  const body = useRef<HTMLTableSectionElement>(null);
  const [active, setActive] = useState(0);
  const activeIndex = Math.min(active, Math.max(0, rows.length - 1));
  useLayoutEffect(() => {
    body.current
      ?.querySelectorAll<HTMLElement>(
        CONTROLS.split(", ")
          .map((c) => `tr ${c}`)
          .join(", "),
      )
      .forEach((el) => el.setAttribute("tabindex", "-1"));
  });
  const rowEls = () =>
    Array.from(
      body.current?.querySelectorAll<HTMLTableRowElement>("tr[data-row-id]") ??
        [],
    );
  const focusRow = (i: number) => {
    const all = rowEls();
    const n = Math.max(0, Math.min(all.length - 1, i));
    setActive(n);
    all[n]?.focus();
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
      controls[Math.max(0, Math.min(controls.length - 1, at + (e.key === "ArrowRight" ? 1 : -1)))]?.focus();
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

  // The count line: only while a preset, a filter or a search narrows the list (DT-3).
  const shown = matching ?? rows.length;
  const countLine =
    url.narrowed && total !== undefined && !state ? (
      <p
        className="mx-1 -mt-1 mb-2 text-phone-footnote leading-4.5 text-text-secondary"
        data-table-count=""
      >
        {labels.countLine(shown, total, sheet.noun)}
        {" · "}
        <button
          type="button"
          onClick={url.clear}
          className={cn("rounded font-medium text-tint-ink", focusRing)}
        >
          {labels.showAll}
        </button>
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
  useSelectionChrome(
    picking
      ? {
          title: labels.selected(count),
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
  const shownForAll = matching ?? total ?? rows.length;
  const phoneHead = picking ? (
    <div
      role="group"
      aria-label={labels.selected(count)}
      className="flex min-h-11 w-full items-center gap-3"
    >
      <h2 className="m-0 flex-1 truncate font-display text-phone-title3 font-bold leading-7 tabular-nums text-text-primary">
        {labels.selected(count)}
      </h2>
      <button
        type="button"
        onClick={() =>
          count < shownForAll ? selection!.selectAll() : selection!.clear()
        }
        className={cn(
          "min-h-11 whitespace-nowrap rounded-lg px-1 text-base font-medium text-tint-ink",
          focusRing,
        )}
      >
        {count < shownForAll
          ? labels.selectAll(shownForAll)
          : labels.deselectAll}
      </button>
    </div>
  ) : null;

  const toolbar = (
    <>
      <div
        ref={bar}
        data-table-toolbar=""
        className={cn(
          "sticky top-[var(--ef-table-top,0px)] z-[4] mb-3 flex min-h-15 items-center gap-2 py-2.5",
          phone
            ? "-mx-4 flex-wrap px-4 py-2 [--ef-table-top:calc(var(--safe-top,0px)+44px)]"
            : "flex-nowrap",
          inFrame && "col-span-full",
        )}
      >
        {phoneHead ? (
          phoneHead
        ) : selectable && count > 0 ? (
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

  const groupAt = (i: number) => (groups ?? []).filter((g) => g.at === i);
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
          <PhoneRows
            sheet={sheet}
            rows={rows}
            groups={groups}
            openId={openId}
            onOpen={canOpen ? open : undefined}
            picking={picking}
            isPicked={(id) => picking && selection!.isSelected(id)}
            onPick={(id) => {
              if (picking) selection!.toggle(id, !selection!.isSelected(id));
              else {
                pendingPick.current = id;
                onSelecting?.(true);
              }
            }}
            canPick={phoneSelect}
            selectLabel={labels.selectRow}
          />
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
          <ul
            aria-label={sheet.label}
            className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-3"
          >
            {rows.map((row, i) => {
              const id = sheet.rowId(row);
              const on = selectable && selection!.isSelected(id);
              return [
                ...groupAt(i).map((g) => (
                  <li
                    key={`g-${g.at}-${g.label}`}
                    className="col-span-full mx-1 mt-3.5 mb-1.5 text-phone-footnote font-semibold leading-4.5 text-text-primary first:mt-0"
                  >
                    {g.label}
                    {g.sub && (
                      <span className="ms-1.5 font-normal text-text-secondary">
                        {g.sub}
                      </span>
                    )}
                  </li>
                )),
                <li
                  key={id}
                  data-row-id={id}
                  onClick={(e) => onRowClick(e, row)}
                  className={cn(
                    "group relative flex min-h-28 cursor-pointer flex-col gap-3 rounded-xl px-4 py-3.5 shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]",
                    on
                      ? "bg-tint-soft"
                      : openId === id
                        ? "bg-background-tertiary"
                        : "bg-background-secondary hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]",
                  )}
                >
                  {canOpen ? (
                    <button
                      type="button"
                      onClick={() => open(row)}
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
                        label={labels.selectRow(sheet.lead.name(row))}
                        onChange={(v, shift) => tick(id, v, shift)}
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
                </li>,
              ];
            })}
          </ul>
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
          ref={grid}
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
                          "inline-flex items-center gap-1 rounded",
                          focusRing,
                        )}
                      >
                        {c.label}
                        {dir === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : dir === "desc" ? (
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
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
          <tbody ref={body}>
            {rows.map((row, i) => {
              const id = sheet.rowId(row);
              const on = selectable && selection!.isSelected(id);
              const current = openId === id;
              return [
                ...groupAt(i).map((g) => (
                  <tr key={`g-${g.at}-${g.label}`}>
                    <th
                      colSpan={ncol}
                      scope="rowgroup"
                      className="sticky top-[calc(var(--ef-table-top,0px)+var(--ef-table-bar-h,60px)+39px)] z-[1] border-b border-separator bg-background-secondary px-3 pb-1.5 pt-4 text-start text-phone-footnote font-semibold leading-4.5 text-text-primary"
                    >
                      {g.label}
                      {g.sub && (
                        <span className="ms-1.5 font-normal text-text-secondary">
                          {g.sub}
                        </span>
                      )}
                    </th>
                  </tr>
                )),
                <tr
                  key={id}
                  data-row-id={id}
                  aria-rowindex={i + 2}
                  aria-selected={selectable ? on : undefined}
                  aria-current={current ? "true" : undefined}
                  tabIndex={i === activeIndex ? 0 : -1}
                  onFocus={(e) => e.target === e.currentTarget && setActive(i)}
                  onKeyDown={(e) => onRowKey(e, row, i)}
                  onClick={(e) => onRowClick(e, row)}
                  className={cn(
                    "outline-none transition-colors duration-100 focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--border-focus))]",
                    canOpen && "cursor-pointer",
                    on
                      ? "bg-tint-soft"
                      : current
                        ? "bg-background-tertiary"
                        : "hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]",
                  )}
                >
                  {selectable && (
                    <td className={cn(CELL, "w-11 pe-0")}>
                      <Tick
                        checked={on}
                        label={labels.selectRow(sheet.lead.name(row))}
                        tabIndex={-1}
                        onChange={(v, shift) => tick(id, v, shift)}
                      />
                    </td>
                  )}
                  {columns.map((c, ci) => (
                    <td
                      key={c.id}
                      className={cn(
                        CELL,
                        c.align === "end" && "text-end",
                        c.quiet && "whitespace-nowrap text-text-secondary",
                        ci === 0 && on && "[&_b]:text-tint-ink",
                      )}
                    >
                      {c.cell(row)}
                    </td>
                  ))}
                  {action && (
                    <td className={cn(CELL, "whitespace-nowrap text-end")}>
                      {action.cell(row)}
                    </td>
                  )}
                </tr>,
              ];
            })}
          </tbody>
        </table>
        {footLine}
      </Rows>
    </div>
  );
}

const HEAD =
  "sticky top-[calc(var(--ef-table-top,0px)+var(--ef-table-bar-h,60px))] z-[2] border-b border-separator bg-background-secondary px-3 py-2.5 text-start text-phone-footnote font-semibold leading-4.5 text-text-secondary first:rounded-ss-xl last:rounded-se-xl";
const CELL =
  "border-b border-separator px-3 py-2 align-middle leading-5 [tr:last-child>&]:border-b-0";

/** Inside TableBeside the rows sit in the first column, under the full-width toolbar. */
function Rows({ wrap, children }: { wrap: boolean; children: ReactNode }) {
  return <div className={wrap ? "min-w-0" : "contents"}>{children}</div>;
}

const HOLD_MS = 500;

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
}) {
  const p = sheet.phone;
  const sorted = [...(groups ?? [])].sort((a, b) => a.at - b.at);
  const cuts = sorted.length
    ? [...(sorted[0]!.at > 0 ? [{ at: 0, label: "" }] : []), ...sorted]
    : [{ at: 0, label: "" }];
  // Press and hold (500ms) ticks the row; the click that ends the press does nothing more.
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; fired: boolean } | null>(null);
  const press = (id: string) => {
    if (!canPick || picking) return;
    const h = {
      fired: false,
      timer: setTimeout(() => {
        h.fired = true;
        onPick(id);
      }, HOLD_MS),
    };
    hold.current = h;
  };
  const release = () => {
    if (hold.current) clearTimeout(hold.current.timer);
  };
  useEffect(() => release, []);
  return (
    <>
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
              <h3 className="mx-1 mb-1.5 mt-3.5 text-phone-footnote font-semibold leading-4.5 text-text-primary">
                {g.label}
                {"sub" in g && g.sub && (
                  <span className="ms-1.5 font-normal text-text-secondary">
                    {g.sub}
                  </span>
                )}
              </h3>
            )}
            <ul
              aria-label={g.label || sheet.label}
              className="overflow-hidden rounded-xl bg-background-secondary [&>li+li]:border-t [&>li+li]:border-separator"
            >
              {part.map((row) => {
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
                    <span className="min-w-0 flex-1" data-clarity-mask="true">
                      <span
                        className={cn(
                          "block truncate text-base font-medium leading-5.5",
                          on ? "text-tint-ink" : "text-text-primary",
                        )}
                      >
                        {p.title(row)}
                      </span>
                      {p.sub && (
                        <span className="block truncate text-phone-footnote leading-4.5 text-text-secondary">
                          {p.sub(row)}
                        </span>
                      )}
                    </span>
                    {p.value && (
                      <span className="flex-none whitespace-nowrap text-end text-phone-footnote leading-4.5 text-text-secondary">
                        {p.value(row)}
                      </span>
                    )}
                  </>
                );
                const cls = cn(
                  "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start transition-colors duration-100",
                  on ? "bg-tint-soft" : openId === id && "bg-background-tertiary",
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
                  if (picking) onPick(id);
                  else onOpen?.(row);
                };
                return (
                  <li key={id} data-row-id={id}>
                    {picking ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        aria-label={selectLabel(sheet.lead.name(row))}
                        onClick={tap}
                        className={cn(cls, "select-none", focusRingInset)}
                      >
                        {inner}
                      </button>
                    ) : onOpen || canPick ? (
                      <button
                        type="button"
                        onClick={tap}
                        {...pressable}
                        className={cn(
                          cls,
                          "select-none [-webkit-touch-callout:none] active:bg-background-tertiary",
                          focusRingInset,
                        )}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div className={cls}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
