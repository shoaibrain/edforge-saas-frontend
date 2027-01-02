/**
 * The Staff directory's cells (P3): the face with its live ring, today in a
 * word, when someone was last seen and their classes. Today and the exact
 * last seen are leaders' only (D-19); a colleague reads the same presence as
 * a coarse word (R-64).
 */
import { useId, type KeyboardEvent, type MouseEvent } from 'react'
import { Check, CircleAlert, KeyRound, PlaneTakeoff, Sunrise } from 'lucide-react'
import type { WaitingSave } from '@edforge/api-client/save-queue'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, periodClockLabel, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { StatusWord, WaitingNote, cn, focusRing } from '@edforge/ui'
import { classesOf, type ActiveWord, type DayWord, type LastSeen, type PersonRow, type StaffCover } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { TodayChip } from '../people-ui/parts'
import { useCoverWords } from './away-words'

export function StaffFace({ row, on, size = 'md', className }: { row: PersonRow; on?: boolean; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const { t } = useTranslation('people')
  return (
    <span className={cn('relative inline-flex flex-none', className)} title={on ? t('staffDir.seen.now') : undefined}>
      <StaffAvatar decorative name={row.name || '?'} size={size} staffId={row.id} photoUrl={row.staff.photoUrl} />
      {on && (
        <i
          aria-hidden="true"
          data-live=""
          className="absolute -bottom-px -right-px block h-2.75 w-2.75 rounded-full bg-[rgb(var(--state-success-mark))] ring-2 ring-background-secondary"
        />
      )}
    </span>
  )
}

/** The frame's `.pulse`: a dot whose ring breathes out, still under Reduce Motion. */
function LiveDot() {
  return <i aria-hidden="true" data-live-ring="" className="block h-2 w-2 flex-none rounded-full bg-[rgb(var(--state-success-mark))] motion-safe:animate-[ef-breathe_2.4s_var(--ease-out)_infinite]" />
}

export function DayWordCell({ row, word }: { row: PersonRow; word: DayWord }) {
  const { t, i18n } = useTranslation('people')
  const clock = (at?: string) => (at ? periodClockLabel(at, i18n.language) : undefined)
  switch (word.kind) {
    case 'plain':
      if (row.today.kind === 'working') return <StatusWord tone="success" label={t('staffDir.day.in')} />
      if (row.today.kind === 'leave' || row.today.kind === 'long') return <StatusWord tone="neutral" glyph={<PlaneTakeoff />} label={t('staffDir.day.leave')} />
      return <TodayChip today={row.today} compact />
    case 'in':
      return <StatusWord tone="success" label={t('staffDir.day.in')} />
    case 'late': {
      const time = clock(word.at)
      return <StatusWord tone="warning" label={time ? t('staffDir.day.late', { time }) : t('staffDir.day.lateNoTime')} />
    }
    case 'half': {
      const time = clock(word.at)
      return <StatusWord tone="neutral" glyph={<Sunrise />} label={time ? t('staffDir.day.half', { time }) : t('staffDir.day.halfNoTime')} />
    }
    case 'absent':
      return <StatusWord tone="danger" label={t('staffDir.day.absent')} />
    case 'leave':
      return <StatusWord tone="neutral" glyph={<PlaneTakeoff />} label={t('staffDir.day.leave')} />
    case 'unmarked':
      return <span className="text-sm text-text-primary phone:leading-4.5">{t('staffDir.day.unmarked')}</span>
  }
}

const FAINT = 'text-[rgb(var(--text-tertiary))]'
const WORDS = 'whitespace-nowrap'

/** Last seen in plain words on the school's clock. `onGive`: TenantAdmin's "Give one" beside No login yet. */
export function LastSeenText({ seen, name, onGive, short, dot = !short }: { seen: LastSeen; name: string; onGive?: () => void; short?: boolean; /** The live dot beside On now: drawn on a quick look, not down a column. */ dot?: boolean }) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const timeZone = useSchoolSettings()?.timezone
  const lang = i18n.language
  const time = (at: string, dropMorning = false) => {
    const text = formatSchoolTime(at, { timeZone, language: lang })
    return dropMorning ? text.replace(/\s?AM$/, '') : text
  }
  switch (seen.kind) {
    case 'now':
      return (
        <span className="inline-flex items-center gap-1.5 font-semibold text-[rgb(var(--state-success-fg))]">
          {dot && <LiveDot />}
          {t('staffDir.seen.now')}
        </span>
      )
    case 'wasOn':
      return <span className={WORDS}>{t('staffDir.seen.wasOn', { time: time(seen.at) })}</span>
    case 'minutes':
      return <span className={WORDS}>{t('staffDir.seen.minutes', { count: seen.n, n: localDigits(seen.n, lang) })}</span>
    case 'hour':
      return <span className={WORDS}>{t('staffDir.seen.hour')}</span>
    case 'morning':
      return <span className={WORDS}>{t('staffDir.seen.morning', { time: time(seen.at, true) })}</span>
    case 'today':
      return <span className={WORDS}>{t('staffDir.seen.today', { time: time(seen.at) })}</span>
    case 'night':
      return <span className={cn(FAINT, WORDS)}>{t('staffDir.seen.night', { time: time(seen.at) })}</span>
    case 'yesterday':
      return <span className={cn(FAINT, WORDS)}>{t('staffDir.seen.yesterday', { time: time(seen.at) })}</span>
    case 'since':
      return <span className={cn(FAINT, WORDS)}>{t('staffDir.seen.since', { date: format(seen.day, 'monthDay') })}</span>
    case 'band':
      return <span className={FAINT}>{t(`presence.${seen.band}`)}</span>
    case 'off':
      return <span className={FAINT}>{t('login.disabled')}</span>
    case 'notYet':
      return <span className={FAINT}>{t('presence.never')}</span>
    case 'noLogin':
      return (
        <span className="inline-flex flex-wrap items-center gap-2">
          <StatusWord tone="warning" glyph={<KeyRound />} label={t('staffDir.seen.noLogin')} />
          {onGive && (
            <button
              type="button"
              onClick={onGive}
              aria-label={t('staffDir.seen.giveOneName', { name })}
              className={cn('inline-flex min-h-6 items-center rounded text-sm font-semibold leading-5.5 text-[rgb(var(--tint-ink))] hover:underline', focusRing)}
            >
              {t('staffDir.seen.giveOne')}
            </button>
          )}
        </span>
      )
  }
}

/** A colleague's presence in a coarse word (R-64). No word when the server left the person out. */
export function ActiveText({ word, short }: { word: ActiveWord | undefined; short?: boolean }) {
  const { t } = useTranslation('people')
  if (!word) return null
  if (word === 'now') {
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-[rgb(var(--state-success-fg))]">
        {!short && <LiveDot />}
        {t('staffDir.active.now')}
      </span>
    )
  }
  return <span className={word === 'earlier' ? undefined : FAINT}>{t(`staffDir.active.${word}`)}</span>
}

export function ClassesText({ row, known = true, className = 'text-[rgb(var(--text-secondary))]' }: { row: PersonRow; known?: boolean; className?: string }) {
  const { t, i18n } = useTranslation('people')
  const list = classesOf(row)
  // The table keeps quiet cells on one line; a teacher with many classes wraps instead of widening the grid past its column.
  return <span className={cn('whitespace-normal', className)}>{list.length ? localDigits(list.join(', '), i18n.language) : known ? t('staffDir.none') : null}</span>
}

const MARK = cn('inline-flex min-h-6 items-center rounded text-sm font-semibold leading-5.5 text-[rgb(var(--tint-ink))] hover:underline', focusRing)
/** "Mark in" as drawn: a text link in the accent. */
const MARK_IN = cn('inline-flex min-h-6 items-center rounded text-sm font-medium leading-5 text-[rgb(var(--tint))] hover:underline phone:leading-4.5', focusRing)

/**
 * Mark in on a Not marked row: one tap records In at the current time. A mark kept on this device
 * shows the waiting line in its place, never as saved (FR-2). A send that failed says so beside
 * the button, which becomes Try again (FR-4); `conflict` = someone else saved the day first.
 */
export function MarkInButton({ name, onPress, busy, kept, failed, onRetry, inRow }: { name: string; onPress: () => void; busy: boolean; kept?: WaitingSave; failed?: boolean | 'conflict'; onRetry?: () => void; /** Inside a phone row, which is itself a link. */ inRow?: boolean }) {
  const { t } = useTranslation('people')
  const timeZone = useSchoolSettings()?.timezone
  const why = useId()
  if (kept && kept.status !== 'parked') return <WaitingNote save={kept} timeZone={timeZone} className="min-w-0" />
  if (failed || kept?.status === 'parked') {
    const retry = onRetry ?? onPress
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1" data-mark-in="failed">
        <span id={why} role="alert" className="inline-flex items-center gap-1.5 text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]">
          <CircleAlert aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={1.75} />
          <span>
            <b className="font-semibold">{t('staffDir.markFailed', { name })}</b> {t(failed === 'conflict' ? 'staffDir.markFailedClash' : 'staffDir.markFailedRest')}
          </span>
        </span>
        <button
          type="button"
          aria-describedby={why}
          onClick={(e) => {
            e.stopPropagation()
            retry()
          }}
          className={MARK}
        >
          {t('staffDir.tryAgain')}
        </button>
      </span>
    )
  }
  // Drawn as a text link; a phone row is one already, and a link can't hold another.
  const Tag = inRow ? 'span' : 'a'
  const press = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!busy) onPress()
  }
  return (
    <span className="inline-flex flex-col items-start gap-0.5" data-mark-in="">
      <Tag
        {...(inRow ? { role: 'link', tabIndex: 0, onKeyDown: (e: KeyboardEvent) => e.key === 'Enter' && press(e) } : { href: '#' })}
        aria-label={t('staffDir.markInName', { name })}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        onClick={press}
        // In a phone row the 24px target overlaps the lines around it, so the row keeps its drawn height.
        className={cn(MARK_IN, inRow && '-my-0.75', busy && 'cursor-default opacity-50 hover:no-underline')}
      >
        {t('staffDir.markIn')}
      </Tag>
    </span>
  )
}

/** Where someone's classes went today ("✓ 5 A goes to Kyle Lindgren"), or the class still without a cover. Nothing while the timetable is unknown. */
export function CoverText({ cover, plain }: { cover: StaffCover | undefined; plain?: boolean }) {
  const words = useCoverWords()
  if (!cover) return null
  const gap = cover.uncovered[0]
  if (gap) return <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--state-warning-fg))]">{words.needs(gap)}</span>
  const goes = words.goesTo(cover)
  if (!goes) return null
  if (plain) return <span data-cover="">{goes}</span>
  return (
    <span className="flex items-center gap-1.5 whitespace-normal text-phone-footnote leading-4.5 text-[rgb(var(--tint-ink))]" data-cover="">
      <Check aria-hidden="true" className="h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
      {goes}
    </span>
  )
}
