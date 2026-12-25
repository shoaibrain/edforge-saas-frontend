/**
 * The Overview lead (rulebook 5.1, P-8): the finding in one sentence, then
 * the figures as one line of text. Never tiles. The eyebrow says when the
 * sentence is true ("This morning, so far").
 */
import { Fragment, useId, type ReactNode } from 'react'
import { cn } from '../../../utils'
import { Skeleton } from '../../Skeleton'

export interface LeadFigure {
  value: ReactNode
  label: ReactNode
}

export interface OverviewLeadProps {
  eyebrow?: ReactNode
  sentence: ReactNode
  figures?: readonly LeadFigure[]
  /** What sits under the lead on phones: the usual jobs (rulebook 5.1 Phone). */
  children?: ReactNode
  className?: string
}

export function OverviewLead({ eyebrow, sentence, figures, children, className }: OverviewLeadProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('mb-5.5 mt-1', className)}>
      {eyebrow && <p className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{eyebrow}</p>}
      <h2
        id={id}
        className={
          /* allow-arbitrary-spacing: the lead sentence is the page's figure, 40px (30px on phones) in the approved Today (.dy-lead h2.fig) */
          "ef-display mb-0 mt-1 text-[40px] leading-11.5 tracking-[-0.015em] tabular-nums [text-wrap:balance] phone:text-[30px] phone:leading-9"
        }
      >
        {sentence}
      </h2>
      {figures && figures.length > 0 && (
        <p className="mb-0 mt-2 text-phone-subhead leading-5.5 text-text-secondary">
          {figures.map((f, i) => (
            <Fragment key={i}>
              {i > 0 && ' · '}
              <b className="font-semibold tabular-nums text-text-primary">{f.value}</b> {f.label}
            </Fragment>
          ))}
        </p>
      )}
      {children}
    </section>
  )
}

/** Loading keeps the lead's shape (today.js leadSkel): the eyebrow, the sentence and the figures line. */
export function OverviewLeadSkeleton({ className }: { className?: string }) {
  return (
    <section aria-hidden="true" className={cn('mb-5.5 mt-1 flex flex-col gap-2.5', className)}>
      <Skeleton className="h-3 w-30" />
      <Skeleton className="h-9.5 w-[64%] phone:h-7.5 phone:w-4/5" />
      <Skeleton className="w-[78%] phone:w-[90%]" />
    </section>
  )
}
