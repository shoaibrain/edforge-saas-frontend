/**
 * The Staff directory's cells (P3): the face with its live ring, today in a
 * word, when someone was last seen and their classes. Today and the exact
 * last seen are leaders' only (D-19); a colleague reads the same presence as
 * a coarse word (R-64).
 */
import { KeyRound, PlaneTakeoff, Sunrise } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, periodClockLabel, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { StatusWord, cn, focusRing } from '@edforge/ui'
import { classesOf, type ActiveWord, type DayWord, type LastSeen, type PersonRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { TodayChip } from '../people-ui/parts'

export function StaffFace({ row, on, size = 'md', className }: { row: PersonRow; on?: boolean; size?: 'md' | 'lg' | 'xl'; className?: string }) {
  const { t } = useTranslation('people')
  return (
    <span className={cn('relative inline-flex flex-none', className)} title={on ? t('staffDir.seen.now') : undefined}>
      <StaffAvatar decorative name={row.name || '?'} size={size} staffId={row.id} photoUrl={row.staff.photoUrl} />
      {on && (
        <i
          aria-hidden="true"
          data-live=""
          className="absolute -bottom-px -right-px block h-3 w-3 rounded-full border-2 border-[rgb(var(--background-secondary))] bg-[rgb(var(--state-success-border))]"
        />
      )}
    </span>
  )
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
      return <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('staffDir.day.unmarked')}</span>
  }
}

const FAINT = 'text-[rgb(var(--text-tertiary))]'
const WORDS = 'whitespace-nowrap'

/** Last seen in plain words on the school's clock. `onGive`: TenantAdmin's "Give one" beside No login yet. */
export function LastSeenText({ seen, name, onGive, short }: { seen: LastSeen; name: string; onGive?: () => void; short?: boolean }) {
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
          {!short && <i aria-hidden="true" className="block h-2 w-2 rounded-full bg-[rgb(var(--state-success-border))] motion-safe:animate-pulse" />}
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
              className={cn('rounded text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline', focusRing)}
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
        {!short && <i aria-hidden="true" className="block h-2 w-2 rounded-full bg-[rgb(var(--state-success-border))] motion-safe:animate-pulse" />}
        {t('staffDir.active.now')}
      </span>
    )
  }
  return <span className={word === 'earlier' ? undefined : FAINT}>{t(`staffDir.active.${word}`)}</span>
}

export function ClassesText({ row, known = true }: { row: PersonRow; known?: boolean }) {
  const { t, i18n } = useTranslation('people')
  const list = classesOf(row)
  return <span className="text-[rgb(var(--text-secondary))]">{list.length ? localDigits(list.join(', '), i18n.language) : known ? t('staffDir.none') : null}</span>
}

const MARK = cn('rounded text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline', focusRing)

/**
 * Mark in on a Not marked row: one tap records In at the current time. Offline it is dimmed and
 * says why; while the save is on its way it is dimmed too, never shown as saved.
 */
export function MarkInButton({ name, onPress, offline, pending }: { name: string; onPress: () => void; offline: boolean; pending: boolean }) {
  const { t } = useTranslation('people')
  const off = offline || pending
  return (
    <span className="inline-flex flex-col items-start gap-0.5" data-mark-in="">
      <button
        type="button"
        aria-label={t('staffDir.markInName', { name })}
        aria-disabled={off || undefined}
        aria-busy={pending || undefined}
        onClick={(e) => {
          e.stopPropagation()
          if (!off) onPress()
        }}
        className={cn(MARK, off && 'cursor-default opacity-50 hover:no-underline')}
      >
        {t('staffDir.markIn')}
      </button>
      {offline && <span className="text-xs text-[rgb(var(--text-secondary))]">{t('staffDir.needsConnection')}</span>}
    </span>
  )
}
