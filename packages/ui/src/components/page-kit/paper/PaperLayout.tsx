/**
 * The Paper layout (places.json layout "Paper"; the approved Print views id-cards, exam-papers and
 * grade-sheets): the paper as it will come out of the printer on one side, and on the other the one
 * sentence that matters, the few choices and the one Print button. On a phone the side follows the
 * paper, and the paper shows its first few pieces.
 */
import type { ReactNode } from 'react'
import { cn } from '../../../utils'
import type { PaperDevice } from './device'

export interface PaperLayoutProps {
  device: PaperDevice
  /** The bar, the sheet and the line under it (PaperMain). */
  main: ReactNode
  /** PaperSide. */
  side: ReactNode
  className?: string
}

export function PaperLayout({ device, main, side, className }: PaperLayoutProps) {
  if (device === 'phone') {
    return (
      <div className={className}>
        {main}
        {side}
      </div>
    )
  }
  return (
    <div
      className={cn(
        'grid grid-cols-[auto_minmax(300px,1fr)] items-start',
        device === 'ipad' ? 'gap-6' : 'gap-9',
        className,
      )}
    >
      {main}
      {side}
    </div>
  )
}

/** The paper's column: its bar (sides, pager), the sheet and the line that says how it prints. */
export function PaperMain({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>
}

export function PaperBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-4">{children}</div>
}

/** One line under the sheet on how it prints (two-sided, which edge). */
export function PaperHow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="mt-1.5 mb-0 flex max-w-142.5 items-start gap-2 text-phone-footnote leading-4.5 text-text-secondary [&>svg]:mt-px [&>svg]:size-4 [&>svg]:flex-none">
      {icon}
      <span>{children}</span>
    </p>
  )
}

export interface PaperSideProps {
  device: PaperDevice
  /** The one sentence: what will print and what is missing. A phone puts it above the paper instead. */
  lead?: ReactNode
  /** The freshness line (FreshLine, OfflineLine) under the lead. */
  fresh?: ReactNode
  children: ReactNode
}

export function PaperSide({ device, lead, fresh, children }: PaperSideProps) {
  const phone = device === 'phone'
  return (
    <aside className={cn('flex flex-col gap-0.5', phone ? 'static mt-4.5' : 'sticky top-18')}>
      {phone ? null : lead}
      {phone ? null : <div className="mt-0.5 mb-4.5 [&_.ef-fresh]:m-0">{fresh}</div>}
      {children}
    </aside>
  )
}

/** The side's sentence, in the display face. */
export function PaperLead({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 text-xl leading-7 font-semibold text-text-primary [font-family:var(--font-display)] [font-variation-settings:'wdth'_88]">
      {children}
    </p>
  )
}

/** On a phone, after the first few pieces: "and 15 more, 2 sheets in all". */
export function PaperMore({ children }: { children: ReactNode }) {
  return <p className="mt-1 mb-0 text-center text-sm leading-5.5 text-text-secondary">{children}</p>
}

/** The pieces a phone shows, one under the other. */
export function PaperPieces({ children }: { children: ReactNode }) {
  return <div className="mt-3.5 mb-1.5 flex flex-col items-center gap-3.5">{children}</div>
}

/** Why this page prints nothing for this person or school: a title and one line, calm, never an error. */
export function PaperCalm({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div role="status" className="mt-2 flex max-w-140 flex-col gap-1.5 rounded-[var(--radius-lg)] bg-background-secondary px-5 py-4.5">
      <b className="text-base leading-5.5 text-text-primary">{title}</b>
      <span className="text-sm leading-5 text-text-secondary">{children}</span>
    </div>
  )
}
