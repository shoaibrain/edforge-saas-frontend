/**
 * A calm detail header (canvas `ap-hero`): back link, title, one subtitle
 * line, the state chip with one sentence, an optional five-step progress, and
 * on the right one primary action, secondary actions and a ⋯ menu. A blocked
 * primary stays visible, disabled, with the reason written beneath it.
 * The back link is the phone's only: from 768 px the shell's breadcrumb is
 * the way back (P-4, S7-07).
 *
 * `variant="page"` is the round-4 page head (`.hd` on a phone, `.lhd` from
 * 768 px): the page's visible <h1> at every width. On a phone the title is
 * the large title, 28 / 34 (26 / 32 under a 13 / 600 `eyebrow` on a pushed
 * page), with the primary action beside it and the `summary` line beneath;
 * from 768 px the title is 24 / 30 with the `description` on the same line
 * ("Students · 272 active · Sunday 21 Mangsir") and the actions at the end:
 * `secondary` from 1024 px, `secondaryMenu` (a MoreMenu holding the same
 * actions) from 768 to 1023 px. `SectionHead` is the section heading (`.sh`).
 *
 * `variant="overview"` is a module overview's head (P-3): the phone keeps the
 * large title; from 768 px the breadcrumb and the sidebar name the page, so
 * the h1 is for screen readers only and the head holds just its links
 * (`secondary`, at every width), e.g. Curriculum on Academics.
 */
import { useId, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { AppPath } from '@edforge/config/back'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { PageSchoolLine } from '../hig/PageSchoolLine'
import { Heading } from '../typography/Heading'
import { BandAction } from './BandAction'

export interface PageHeroStep {
  count: number
  /** 1-based. */
  current: number
  /** "Step 2 of 5: Scheduled" for screen readers. */
  ariaLabel: string
  /** "Step 2 of 5 · next: start the exam". */
  label: ReactNode
}

export interface PageHeroPrimary {
  label: string
  onClick: () => void
  disabled?: boolean
  /** Why it is disabled, shown under the button and in aria-describedby. */
  reason?: ReactNode
  busy?: boolean
  /** Page head only: the icon tile; a phone shows the icon alone in a 44 px circle. */
  icon?: ReactNode
  /** Page head only: a link when set. */
  href?: string
}

export interface PageHeroProps {
  /** `detail` (default): the record header. `page`: the round-4 page head. `overview`: a module overview's head. */
  variant?: 'detail' | 'page' | 'overview'
  /** Page head: the 13 / 600 line above a pushed page's title. */
  eyebrow?: ReactNode
  /** Page head, 768 px and up: the short line after the title. */
  description?: ReactNode
  /** Page head, 768 px and up: the `description` sits under the title (a count: "48 people") instead of after it. */
  descriptionBelow?: boolean
  /** Page head, phone: the summary line under the title (a `FactsLine variant="summary"`). */
  summary?: ReactNode
  /** Page head, 768–1023 px: a MoreMenu with the `secondary` actions. */
  secondaryMenu?: ReactNode
  /**
   * The way back: the phone's only, unless `everyWidth` keeps it
   * from 768 px too, for a linked page opened from its module's Overview
   * ("‹ Academics" above Curriculum, P-3).
   */
  back?: { label: string; href?: AppPath; onClick?: () => void; everyWidth?: boolean }
  title: ReactNode
  subtitle?: ReactNode
  state?: { chip: ReactNode; sentence: ReactNode }
  steps?: PageHeroStep
  primary?: PageHeroPrimary
  secondary?: ReactNode
  menu?: ReactNode
  /** A line under the state, e.g. the teacher note. */
  note?: ReactNode
  className?: string
}

export function PageHero(props: PageHeroProps) {
  return props.variant === 'page' || props.variant === 'overview' ? <PageHead {...props} /> : <DetailHero {...props} />
}

function DetailHero({ back, title, subtitle, state, steps, primary, secondary, menu, note, className }: PageHeroProps) {
  const reasonId = useId()
  return (
    <header className={cn('flex flex-wrap items-start gap-6 pb-2 pt-1', className)}>
      <div className="flex min-w-0 flex-1 basis-[32rem] flex-col gap-1.5">
        {back && (
          <a
            href={back.href ?? '#'}
            onClick={back.onClick ? (e) => { e.preventDefault(); back.onClick?.() } : undefined}
            className={cn(
            'mb-1 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-[rgb(var(--text-secondary))] no-underline hover:text-[rgb(var(--text-primary))]',
            back.everyWidth ? 'inline-flex' : 'hidden phone:inline-flex',
            focusRing,
          )}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {back.label}
          </a>
        )}
        <h1 className="m-0 text-3xl font-bold tracking-tight text-[rgb(var(--text-primary))] sm:text-4xl">{title}</h1>
        {subtitle && <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{subtitle}</p>}
        {state && (
          <p className="m-0 mt-1.5 flex flex-wrap items-center gap-2.5 text-lg font-medium text-[rgb(var(--text-primary))]">
            {state.chip}
            <span>{state.sentence}</span>
          </p>
        )}
        {steps && (
          <>
            <span role="img" aria-label={steps.ariaLabel} className="mt-1.5 grid max-w-md gap-1" style={{ gridTemplateColumns: `repeat(${steps.count}, minmax(0, 1fr))` }}>
              {Array.from({ length: steps.count }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-1 rounded-sm',
                    i + 1 < steps.current ? 'bg-[rgb(var(--crayon-teal))]' : i + 1 === steps.current ? 'bg-[rgb(var(--crayon-violet))]' : 'bg-[rgb(var(--background-tertiary))]',
                  )}
                />
              ))}
            </span>
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{steps.label}</span>
          </>
        )}
        {note && <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{note}</p>}
      </div>
      {(primary || secondary || menu) && (
        <div className="flex flex-wrap items-start justify-end gap-2">
          {secondary}
          {primary && (
            <span className="flex flex-col items-end gap-1">
              <button
                type="button"
                onClick={primary.onClick}
                disabled={primary.disabled || primary.busy}
                aria-busy={primary.busy || undefined}
                aria-describedby={primary.disabled && primary.reason ? reasonId : undefined}
                className={cn(
                  'h-11 rounded-xl bg-[rgb(var(--action-primary-bg))] px-5 text-base font-semibold text-[rgb(var(--action-primary-fg))] shadow-sm hover:bg-[rgb(var(--action-primary-bg-hover))] disabled:cursor-not-allowed disabled:opacity-50',
                  focusRing,
                )}
              >
                {primary.label}
              </button>
              {primary.disabled && primary.reason && (
                <span id={reasonId} className="max-w-xs text-right text-xs text-[rgb(var(--text-secondary))]">
                  {primary.reason}
                </span>
              )}
            </span>
          )}
          {menu}
        </div>
      )}
    </header>
  )
}

function PageHead({ variant, back, eyebrow, title, description, descriptionBelow, summary, primary, secondary, secondaryMenu, menu, className }: PageHeroProps) {
  const overview = variant === 'overview'
  // A phone's title and school are the shell's bar or the phone frame; wider, this head draws them.
  const phone = useIsPhone()
  const reasonId = useId()
  const reason = primary?.disabled && primary.reason ? reasonId : undefined
  const action = (round: boolean) =>
    primary && (
      <BandAction
        tone="primary"
        icon={primary.icon}
        href={primary.href}
        onClick={primary.onClick}
        disabled={primary.disabled}
        busy={primary.busy}
        aria-describedby={reason}
        shape={round ? 'round' : 'pill'}
        className={round ? 'md:hidden' : 'hidden md:inline-flex'}
      >
        {primary.label}
      </BandAction>
    )
  // With its line below, this is the kit's `.ph`: 8px above the title, the actions level with the foot of the words,
  // and 20px below, 16 of which are the page's own gap.
  const stacked = descriptionBelow && !overview
  const heading = (
    <h1 className={cn('large-title m-0 min-w-0 flex-1 text-[rgb(var(--text-primary))] md:title-1 md:flex-none', overview && 'md:sr-only')}>
      {eyebrow && <span className="mb-0.5 block font-sans text-phone-footnote font-semibold leading-4.5 tracking-normal text-[rgb(var(--text-secondary))]">{eyebrow}</span>}
      <span className={cn('block md:inline', eyebrow && 'max-md:text-phone-title2 max-md:leading-8')}>{title}</span>
    </h1>
  )
  const under = (
    <>
      {!overview && !phone && <PageSchoolLine />}
      {description && descriptionBelow && <p className={cn('m-0 hidden text-sm tabular-nums text-[rgb(var(--text-secondary))] md:block', stacked ? 'mt-1' : 'mt-0.5')}>{description}</p>}
    </>
  )
  return (
    <header className={cn('flex flex-col pb-3 md:pb-2.5', stacked && 'md:pb-1 md:pt-2', className)}>
      {back && (
        <a
          href={back.href ?? '#'}
          onClick={back.onClick ? (e) => { e.preventDefault(); back.onClick?.() } : undefined}
          className={cn(
            'mb-1 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-[rgb(var(--text-secondary))] no-underline hover:text-[rgb(var(--text-primary))]',
            back.everyWidth ? 'inline-flex' : 'hidden phone:inline-flex',
            focusRing,
          )}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {back.label}
        </a>
      )}
      <div className={cn('flex items-end gap-3 md:flex-wrap md:items-center md:gap-x-2.5 md:gap-y-2', stacked && 'md:items-end md:gap-x-3')}>
        {stacked ? (
          <div className="min-w-0 flex-1 md:min-w-60">
            {heading}
            {under}
          </div>
        ) : (
          heading
        )}
        {description && !descriptionBelow && (
          <span className="hidden min-w-0 text-sm tabular-nums text-[rgb(var(--text-secondary))] md:inline">
            <span aria-hidden="true">· </span>
            {description}
          </span>
        )}
        {(primary || secondary || secondaryMenu || menu) && (
          <div className="flex shrink-0 items-center gap-2 md:ml-auto">
            {secondary && <div className={cn('items-center gap-2', overview ? 'flex' : 'hidden lg:flex')}>{secondary}</div>}
            {secondaryMenu && <div className="hidden md:flex lg:hidden">{secondaryMenu}</div>}
            {action(true)}
            {action(false)}
            {menu}
          </div>
        )}
      </div>
      {!stacked && under}
      {reason && (
        <span id={reasonId} className="mt-1 self-end text-right text-xs text-[rgb(var(--text-secondary))]">
          {primary?.reason}
        </span>
      )}
      {summary && <div className="md:hidden">{summary}</div>}
    </header>
  )
}

export interface SectionHeadProps {
  title: ReactNode
  /** The quiet words after the title: "from the calendar". */
  note?: ReactNode
  /** The section's one link at the end: "Calendar". An arrow follows it. */
  more?: { label: ReactNode; href?: string; onClick?: () => void }
  level?: 2 | 3
  id?: string
  className?: string
}

/** A section heading (round 4 `.sh`): 20 / 700, a quiet note, one link at the end. */
export function SectionHead({ title, note, more, level = 2, id, className }: SectionHeadProps) {
  return (
    <div className={cn('mb-2 mt-6 flex items-baseline gap-2', className)}>
      <Heading level={level} id={id} className="m-0 text-xl font-bold leading-6.5 tracking-[-0.01em]">
        {title}
      </Heading>
      {note && <small className="text-phone-footnote font-medium text-[rgb(var(--text-secondary))]">{note}</small>}
      {more && (
        <a
          href={more.href ?? '#'}
          onClick={more.onClick ? (e) => { e.preventDefault(); more.onClick?.() } : undefined}
          className={cn('ml-auto inline-flex min-h-11 items-center gap-1 self-center rounded-md text-phone-subhead font-medium text-[rgb(var(--tint))] no-underline lg:min-h-0', focusRing)}
        >
          {more.label}
          <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  )
}
