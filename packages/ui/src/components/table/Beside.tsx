/**
 * What sits beside the table (FS-14, DT-3, N-13): the quick look and the
 * record pane, the frame that places them, and the record's own pieces.
 *
 * - Quick look (`QuickLookCard`, `.ql`): a row click opens a card beside the grid, 384px from
 *   1280 and 340px on an iPad held sideways, sticky 8px under the toolbar so
 *   it stays in view as the list scrolls. It slides 12px and fades in on the
 *   first open, then cross-fades between records. Esc or × closes it and
 *   hands focus back to the row; ↑ ↓ on the grid move it through the rows.
 *   It ends in the link to the whole record.
 * - Record pane (`.splitv-r`): the record beside the list, 460px from 1280
 *   and 440px on an iPad held sideways, sticky 12px under the toolbar and
 *   scrolling on its own.
 * - Narrower (an upright iPad): the quick look sits above the table in the
 *   page; the record pane is the record's own page.
 * - Phone: no card beside or above anything. A row pushes the record
 *   (`TableBeside` shows `pushed` as the page while a record is open).
 *
 * `TableBeside` tells the DataTable inside it that something is open beside
 * it, so the columns marked `besideHidden` step out on their own.
 */
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useShellScrollPart } from '../../hooks/useShellScroll'
import { useTableLabels } from './labels'

export type BesideKind = 'quick' | 'pane'

/** True while a quick look or a record pane is drawn beside the grid. */
const BesideContext = createContext(false)

export function useBeside(): boolean {
  return useContext(BesideContext)
}

export interface TableBesideProps {
  /** `quick`: the quick look; `pane`: the record pane (N-13). */
  kind: BesideKind
  /** The open record's card (`QuickLook`) or pane body (`RecordPane`), or nothing when no row is open. */
  side?: ReactNode
  /** The page's back row and the record, for a phone and (for a pane) an upright iPad. Leave out when a row tap navigates to the record's own route. */
  pushed?: ReactNode
  /** The DataTable. */
  children: ReactNode
  /** Cells are 8px from their sides in place of 12px, so the list keeps inside its column beside the card (kit people `.tbl-ql`). The tick column is unchanged. */
  snug?: boolean
  className?: string
}

export function TableBeside({ kind, side, pushed, children, snug, className }: TableBesideProps) {
  const breakpoint = useBreakpoint()
  const wide = breakpoint === 'desktop'
  const open = side !== undefined && side !== null && side !== false
  const pushes = !!pushed && (breakpoint === 'phone' || (kind === 'pane' && breakpoint === 'tablet'))
  if (open && pushes) return <>{pushed}</>
  // A phone never shows a card beside or above the list: a row pushes the record.
  const shows = open && breakpoint !== 'phone'
  // The quick look sits beside the grid on an iPad held either way (340px); the record pane only once it is wide.
  const beside = open && (wide || (kind === 'quick' && breakpoint === 'tablet'))
  return (
    <BesideContext.Provider value={beside}>
      <div
        data-table-beside={kind}
        data-open={open ? 'true' : 'false'}
        className={cn(
          beside
            ? cn(
                'grid items-start',
                kind === 'quick'
                  ? 'grid-cols-[minmax(0,1fr)_340px] gap-6 xl:grid-cols-[minmax(0,1fr)_384px]'
                  : 'grid-cols-[minmax(0,1fr)_440px] gap-4 xl:grid-cols-[minmax(0,1fr)_460px]',
              )
            : 'flex flex-col gap-4',
          beside && 'gap-y-0',
          snug && '[&_:is(td,th):not([data-tick])]:px-2',
          className,
        )}
      >
        {children}
        {shows && (
          <div
            data-table-side=""
            className={cn(
              'min-w-0',
              beside
                ? cn(
                    'sticky max-h-[calc(100dvh-var(--ef-table-top,var(--ef-bar-h,0px))-var(--ef-table-bar-h,60px)-24px)] overflow-y-auto overscroll-contain rounded-2xl',
                    kind === 'quick'
                      ? 'top-[calc(var(--ef-table-top,var(--ef-bar-h,0px))+var(--ef-table-bar-h,60px)+8px)]'
                      : 'top-[calc(var(--ef-table-top,var(--ef-bar-h,0px))+var(--ef-table-bar-h,60px)+12px)]',
                  )
                : 'order-first',
            )}
          >
            {side}
          </div>
        )}
      </div>
    </BesideContext.Provider>
  )
}

export interface QuickLookCardProps {
  /** The record's id: a new id cross-fades the card instead of sliding it in again. */
  recordId: string
  /** "Quick look"; the card's accessible name. */
  label?: string
  /** The face: the person's photo at 56px, or the record's own mark. */
  face?: ReactNode
  /** The name people scan. */
  title: ReactNode
  /** One quiet line: the class and student ID, the invoice number. */
  sub?: ReactNode
  /** The close button's name. */
  closeLabel?: string
  /** Finance's frames draw the close as a 36px circle with a thin cross. */
  roomyClose?: boolean
  onClose: () => void
  /** The facts (`QuickLookFacts`), or the card's own blocks. */
  children?: ReactNode
  /** The way to the whole record ("Open profile"), first in the foot. */
  record?: { label: string; href?: string; onOpen?: () => void }
  /** The one or two things to do from here ("Message Sarita"). */
  actions?: ReactNode
  className?: string
}

/** The quick-look card beside the grid (`.ql`, DT-3). */
export function QuickLookCard({ recordId, label, face, title, sub, closeLabel, onClose, roomyClose, children, record, actions, className }: QuickLookCardProps) {
  const labels = useTableLabels()
  const sideBySide = useBeside()
  // The card slides in on its first open; a new record only cross-fades.
  const firstId = useRef(recordId)
  // Esc closes it wherever focus is, unless a dialog sits on top or the grid already did.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      close.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  return (
    <aside
      aria-label={label ?? labels.quickLook}
      data-quick-look=""
      data-clarity-mask="true"
      className={cn('rounded-2xl bg-background-secondary p-5 shadow-raised', sideBySide && 'animate-ql-in motion-reduce:animate-none', className)}
    >
      <div key={recordId} className={cn(recordId !== firstId.current && 'animate-ql-swap motion-reduce:animate-none')}>
        <div className="mb-4 flex items-center gap-3">
          {face}
          <div className="min-w-0 flex-1">
            <h3 className="m-0 truncate text-lg font-semibold leading-6 tracking-normal text-text-primary">{title}</h3>
            {sub && <p className="m-0 truncate text-phone-footnote leading-5.5 tabular-nums text-text-secondary">{sub}</p>}
          </div>
          <CloseButton label={closeLabel ?? labels.close} onPress={onClose} roomy={roomyClose} />
        </div>
        {children}
        {(record || actions) && (
          <div className="mt-5 flex flex-wrap gap-2">
            {record && <RecordLink {...record} />}
            {actions}
          </div>
        )}
      </div>
    </aside>
  )
}

/** The quick look's facts: a 120px name column and the value (`.kv`). */
export function QuickLookFacts({ facts }: { facts: readonly { term: ReactNode; value: ReactNode }[] }) {
  return (
    <dl className="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm leading-5">
      {facts.map((f, i) => (
        <div key={i} className="contents">
          <dt className="text-text-secondary">{f.term}</dt>
          <dd className="m-0 min-w-0 text-text-primary">{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Quiet words inside a fact: the invoice number under the amount, the masked mobile. */
export function Quiet({ children }: { children: ReactNode }) {
  return <span className="tabular-nums text-text-secondary">{children}</span>
}

function CloseButton({ label, onPress, roomy }: { label: string; onPress: () => void; roomy?: boolean }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      data-close=""
      className={cn(
        'relative grid flex-none place-items-center rounded-full bg-background-tertiary text-text-secondary after:absolute after:-inset-1.5',
        roomy ? 'h-9 w-9' : 'h-8 w-8',
        focusRing,
      )}
    >
      <X className={roomy ? 'h-4.5 w-4.5' : 'h-4 w-4'} strokeWidth={roomy ? 1.75 : 2.25} aria-hidden="true" />
    </button>
  )
}

/** The way to the whole record: a gray button in the quick look ("Open profile"). */
function RecordLink({ label, href, onOpen }: { label: string; href?: string; onOpen?: () => void }) {
  const cls = cn(
    'inline-flex min-h-10 touch:min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-background-tertiary px-4 text-sm touch:text-base font-semibold leading-5.5 text-text-primary no-underline hover:brightness-[.97] active:scale-[.96]',
    focusRing,
  )
  if (href)
    return (
      <a
        href={href}
        className={cls}
        onClick={
          onOpen
            ? (e) => {
                if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                e.preventDefault()
                onOpen()
              }
            : undefined
        }
      >
        {label}
      </a>
    )
  return (
    <button type="button" onClick={onOpen} className={cls}>
      {label}
    </button>
  )
}

/** A plain action in the quick look's foot or the record's action row: tint words, an icon before them. */
export function SideAction({ icon, children, onPress, href, tone = 'plain' }: { icon?: ReactNode; children: ReactNode; onPress?: () => void; href?: string; tone?: 'plain' | 'tonal' | 'job' | 'gray' }) {
  const cls = cn(
    'inline-flex flex-none items-center justify-center gap-1.5 whitespace-nowrap text-sm font-semibold leading-5.5 no-underline transition-colors duration-150 [&_svg]:h-5 [&_svg]:w-5',
    tone === 'tonal'
      ? 'h-9 touch:h-11 rounded-full bg-tint-soft px-3.5 text-tint-ink touch:px-4.5 touch:text-phone-subhead'
      : tone === 'job'
        ? 'h-9 touch:h-11 gap-2 rounded-full bg-background-tertiary pe-3.5 ps-3 font-medium text-text-primary hover:brightness-[.97] active:scale-[.96] [&_svg]:h-4 [&_svg]:w-4'
        : tone === 'gray'
          ? 'min-h-10 touch:min-h-11 gap-2 rounded-xl bg-background-tertiary px-4 text-text-primary touch:text-base hover:brightness-[.97] active:scale-[.96]'
          : 'min-h-10 touch:min-h-11 rounded-xl px-4 text-tint hover:bg-tint-soft hover:text-tint-ink touch:text-base',
    focusRing,
  )
  const inner = (
    <>
      {icon}
      {children}
    </>
  )
  return href ? (
    <a href={href} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onPress} className={cls}>
      {inner}
    </button>
  )
}

export interface RecordPaneProps {
  /** "Aarav Sharma’s record"; the pane's accessible name beside the list. */
  label: string
  children: ReactNode
  className?: string
}

/** The record beside the list (`.splitv-r` + `.rec`, N-13); on a phone it is the pushed page's body. */
export function RecordPane({ label, children, className }: RecordPaneProps) {
  const phone = useBreakpoint() === 'phone'
  return (
    <section
      aria-label={phone ? undefined : label}
      data-record-pane=""
      data-clarity-mask="true"
      className={cn(phone ? 'pb-6 pt-1' : 'rounded-2xl bg-background-secondary px-5 pb-5.5 pt-5 shadow-raised', className)}
    >
      {children}
    </section>
  )
}

/**
 * The record's head: the face at 72px, the name in the display face, one quiet
 * line. On a phone the record is its own pushed screen (DT-5, a frame with
 * `titleDisplay="content"`): the name is its h1, and the bar takes the name
 * once it scrolls under.
 */
export function RecordHead({ face, name, sub }: { face?: ReactNode; name: ReactNode; sub?: ReactNode }) {
  const phone = useBreakpoint() === 'phone'
  const title = useRef<HTMLHeadingElement>(null)
  useShellScrollPart('title', title, phone)
  const Name = phone ? 'h1' : 'h2'
  return (
    <div className="flex items-center gap-3.5">
      {face}
      <div className="min-w-0">
        <Name ref={title} className={cn('m-0 font-display font-bold tracking-[-0.005em] text-text-primary', phone ? 'text-phone-title2 leading-8' : 'text-phone-title3 leading-7')}>{name}</Name>
        {sub && <p className="m-0 mt-0.5 text-sm leading-5 tabular-nums text-text-secondary">{sub}</p>}
      </div>
    </div>
  )
}

/** The record's action row: the likely step (tonal), then the way to the whole profile. */
export function RecordActions({ children, record }: { children?: ReactNode; record?: { label: string; href?: string; onOpen?: () => void } }) {
  return (
    <div className="mb-0.5 mt-4 flex flex-wrap items-center gap-2">
      {children}
      {record && (
        <SideAction href={record.href} onPress={record.onOpen}>
          {record.label}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </SideAction>
      )}
    </div>
  )
}

/** One part of the record under a hairline: a 13px head with a quiet aside ("24 of 25 days · 2 late"), one level under the record's name. */
export function RecordSection({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const Title = useBreakpoint() === 'phone' ? 'h2' : 'h3'
  return (
    <section className="mt-4 border-t-[0.5px] border-separator pt-4.5">
      <Title className="m-0 mb-2.5 flex items-baseline justify-between gap-3 text-phone-footnote font-semibold leading-4.5 text-text-secondary">
        {title}
        {aside && <span className="font-normal tabular-nums">{aside}</span>}
      </Title>
      {children}
    </section>
  )
}

/**
 * People or things the record links to (family, siblings): 56px rows with a
 * face, two lines and a chevron. On a phone the rows sit in an inset card on
 * the warm ground, as the review's pushed record draws them; in the pane they
 * sit on the pane itself.
 */
export function RecordList({ children }: { children: ReactNode }) {
  const phone = useBreakpoint() === 'phone'
  return <ul className={cn('-mx-2 my-0 list-none p-0', phone && 'overflow-hidden rounded-xl bg-background-secondary')}>{children}</ul>
}

export function RecordListItem({ face, title, sub, href, onPress }: { face?: ReactNode; title: ReactNode; sub?: ReactNode; href?: string; onPress?: () => void }) {
  const phone = useBreakpoint() === 'phone'
  const cls = cn('flex min-h-14 w-full items-center gap-3 py-1.5 text-start no-underline transition-colors duration-150 hover:bg-background-tertiary', phone ? 'px-4' : 'rounded-xl px-2', focusRing)
  const inner = (
    <>
      {face}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base leading-5.5 text-text-primary">{title}</span>
        {sub && <span className="block truncate text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{sub}</span>}
      </span>
      <ChevronRight className="h-4 w-4 flex-none text-text-tertiary" aria-hidden="true" />
    </>
  )
  return (
    <li>
      {href ? (
        <a href={href} className={cls}>
          {inner}
        </a>
      ) : (
        <button type="button" onClick={onPress} className={cls}>
          {inner}
        </button>
      )}
    </li>
  )
}

/** A line of the record: quiet words with the part that matters in ink. */
export function RecordLine({ children }: { children: ReactNode }) {
  return <p className="m-0 text-phone-subhead leading-5.5 text-text-secondary [&_b]:font-semibold [&_b]:text-text-primary">{children}</p>
}
