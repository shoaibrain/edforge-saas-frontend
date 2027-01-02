/**
 * The record rule (design 2.0.1, students/record and staff/staff-profile): a
 * record is grouped one-line rows. A small heading sits over an inset group;
 * each row says what matters in one line and, when it opens something, carries
 * a chevron and opens its page one level down. A row that only tells has no
 * chevron and does not react.
 *
 * `variant="list"` is the other drawn group, the kit's plain list
 * (.ef-group of .ef-rowitem, design 2.0.14): the chevron is in the text's ink.
 * `variant="ruled"` is the academics list (`.lgrp` of `.li`): a hairline between
 * rows and a 15/20 semibold title.
 */
import { Children, createContext, useContext, useId, type MouseEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../../utils'

/** The record frame's focus: a 2px tint ring, 2px out, 6px corners. */
export const recordFocus = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-tint!'

/** `now`: Needs attention (tinted, titles bold). `quiet`: paperwork (titles regular). */
export type RecordGroupTone = 'default' | 'now' | 'quiet'

/** `record`: a record page's rows. `list`: the plain list's, with the chevron in ink. `ruled`: hairlines and semibold titles. */
export type RecordGroupVariant = 'record' | 'list' | 'ruled'

const ToneContext = createContext<RecordGroupTone>('default')
const VariantContext = createContext<RecordGroupVariant>('record')

export interface RecordGroupProps {
  /** The small heading over the group. Omit for a group with no heading. */
  heading?: ReactNode
  /** Accessible name when there is no heading. */
  'aria-label'?: string
  /** A line under the group (12/16, tertiary). */
  footer?: ReactNode
  tone?: RecordGroupTone
  variant?: RecordGroupVariant
  className?: string
  children: ReactNode
}

export function RecordGroup({ heading, 'aria-label': ariaLabel, footer, tone = 'default', variant = 'record', className, children }: RecordGroupProps) {
  const id = useId()
  return (
    <section
      aria-labelledby={heading ? id : undefined}
      aria-label={heading ? undefined : ariaLabel}
      data-tone={tone}
      className={cn('mb-6', className)}
    >
      {heading && (
        <h2
          id={id}
          className={cn(
            'mx-4 mb-1.5 mt-0 text-phone-footnote font-semibold leading-4.5',
            tone === 'now' ? 'text-state-warning-fg' : 'text-text-secondary',
          )}
        >
          {heading}
        </h2>
      )}
      <ul
        className={cn(
          variant === 'list' && 'ef-group',
          // The group is one surface and clips its corners. Only `ruled` draws a line between its rows.
          variant === 'ruled' && 'divide-x-0 divide-y-[0.5px] divide-solid divide-separator',
          'm-0 list-none overflow-hidden rounded-xl p-0',
          tone === 'now'
            ? 'bg-[color-mix(in_srgb,rgb(var(--state-warning-mark))_10%,rgb(var(--background-secondary)))]'
            : 'bg-background-secondary',
        )}
      >
        <VariantContext.Provider value={variant}>
          <ToneContext.Provider value={tone}>
            {Children.toArray(children).map((row, i) => (
              <li key={(row as { key?: string }).key ?? i}>
                {row}
              </li>
            ))}
          </ToneContext.Provider>
        </VariantContext.Provider>
      </ul>
      {footer && <p className="mx-4 mb-0 mt-1.5 text-xs leading-4 text-text-tertiary">{footer}</p>}
    </section>
  )
}

export interface RecordRowJob {
  label: string
  icon?: ReactNode
  onPress: () => void
}

export interface RecordRowProps {
  /** One line: what matters about this part of the record. */
  title: ReactNode
  /** The line under it. */
  sub?: ReactNode
  /** `warn` and `danger` colour the line under the title. */
  subTone?: 'warn' | 'danger'
  /** Before the title, e.g. the day on an attendance page. */
  lead?: ReactNode
  /** Under the line, e.g. a term's attendance at a glance. */
  after?: ReactNode
  /** At the end: a date or an amount. */
  value?: ReactNode
  /** The value in primary ink and semibold (a grade, a balance). */
  strongValue?: boolean
  /** One small job on the row itself ("Add reason"). */
  job?: RecordRowJob
  /** The row opens its page: a link... */
  href?: string
  /** ...handled by the page (client routing). */
  onPress?: () => void
  /** Title weight 500 in any group, for rows that read as facts (a day's note). */
  light?: boolean
  className?: string
}

const ROW = 'flex min-h-14 w-full items-center gap-3 border-0 px-4 py-2 text-left text-inherit no-underline'

export function RecordRow({ title, sub, subTone, lead, after, value, strongValue, job, href, onPress, light, className }: RecordRowProps) {
  const tone = useContext(ToneContext)
  const variant = useContext(VariantContext)
  const opens = href !== undefined || onPress !== undefined
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-text-primary',
            variant === 'ruled' ? 'text-phone-subhead leading-5' : 'text-base leading-5.5',
            variant === 'ruled' ? 'font-semibold' : light ? 'font-medium' : tone === 'now' ? 'font-semibold' : tone === 'quiet' ? 'font-normal' : 'font-medium',
          )}
        >
          {title}
        </span>
        {sub && (
          <span
            className={cn(
              'block text-phone-footnote leading-4.5',
              subTone === 'warn' ? 'text-state-warning-fg' : subTone === 'danger' ? 'text-state-danger-fg' : 'text-text-secondary',
            )}
          >
            {sub}
          </span>
        )}
        {after}
      </span>
      {value !== undefined && (
        <span
          className={cn(
            'whitespace-nowrap text-phone-footnote leading-4.5 tabular-nums',
            strongValue ? 'font-semibold text-text-primary' : 'text-text-secondary',
          )}
        >
          {value}
        </span>
      )}
      {job && <RowJob job={job} />}
    </>
  )
  const fill = tone === 'now' ? 'bg-transparent' : 'bg-background-secondary'
  if (!opens) return <div className={cn(ROW, fill, 'cursor-default', className)}>{body}</div>
  const cls = cn(
    ROW,
    fill,
    'cursor-pointer font-sans transition-colors duration-150',
    'hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]',
    recordFocus,
    // Inside the row, so the group's clipped corners do not cut the ring.
    'focus-visible:-outline-offset-2! focus-visible:rounded-md!',
    className,
  )
  const chevron = <ChevronRight aria-hidden="true" className={cn('flex-none', variant === 'list' ? 'h-4.5 w-4.5 text-text-primary' : variant === 'ruled' ? 'h-4.5 w-4.5 text-text-tertiary' : 'h-5 w-5 text-text-tertiary')} />
  if (href !== undefined) {
    const onClick = onPress
      ? (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
          e.preventDefault()
          onPress()
        }
      : undefined
    return (
      <a href={href} onClick={onClick} className={cls}>
        {body}
        {chevron}
      </a>
    )
  }
  return (
    <button type="button" onClick={onPress} className={cls}>
      {body}
      {chevron}
    </button>
  )
}

function RowJob({ job }: { job: RecordRowJob }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        job.onPress()
      }}
      className={cn(
        'relative inline-flex h-9 flex-none items-center gap-2 rounded-full border-0 bg-background-tertiary pe-3.5 ps-3 text-sm font-medium leading-5.5 text-text-primary',
        'transition-colors duration-150 hover:bg-tint-soft hover:text-tint-ink after:absolute after:inset-x-0 after:-inset-y-1 after:content-[""]',
        '[&_svg]:h-5 [&_svg]:w-5',
        recordFocus,
      )}
    >
      {job.icon}
      {job.label}
    </button>
  )
}

export interface RecordColumnsProps {
  /** The first column: what needs the person now, then this term. */
  start: ReactNode
  /** The second column on iPad and desktop; under the first on a phone. */
  end: ReactNode
  className?: string
}

/** Two balanced columns on iPad and desktop (gap 24), one column on a phone. */
export function RecordColumns({ start, end, className }: RecordColumnsProps) {
  return (
    <div className={cn('grid items-start gap-x-6 [grid-template-columns:1fr_1fr] phone:block', className)}>
      <div className="min-w-0">{start}</div>
      <div className="min-w-0">{end}</div>
    </div>
  )
}
