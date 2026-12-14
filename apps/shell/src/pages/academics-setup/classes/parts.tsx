import { Link } from '@tanstack/react-router'
import { Sun, Sunrise } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, periodClockLabel } from '@edforge/date-utils'
import { readApiError, readDomainCode } from '@edforge/api-client'
import { Button, InlineAlert, cn, focusRing } from '@edforge/ui'
import { schedulingErrorKey } from '@/lib/scheduling/errors'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import type { ClassGroup, Shift } from './grades'
import { STAGE_TONE, type Stage } from './stages'

export const SCHOOL_DAY_HREF = '/academics/setup/day'
export const NEW_CLASSROOM_HREF: string = '/academics/classrooms/create'
/** The new-classroom form opened on a grade, so its courses come first (#1038). */
export const newClassroomSearch = (grade: string | null | undefined) => (grade ? { grade } : {})
export const classroomHref = (sectionId: string) => `/academics/classrooms/${sectionId}`
export const bellSearch = (bellScheduleId: string) => ({ shift: bellScheduleId })

export function useClassesText() {
  const { t, i18n } = useTranslation('scheduling')
  const language = i18n.language
  const n = (value: number) => localDigits(String(value), language)
  const k = (key: string, values?: Record<string, unknown>) => t(`classes.${key}`, values)
  return { t, k, n, language }
}

/** "13:30" → "1:30 PM" (English) or "1:30" (Nepali), in the UI's digits: the one time format of the school day and the timetable. */
export function clock(value: string | null, language: string): string {
  if (!value) return ''
  return localDigits(periodClockLabel(value, language), language)
}

export function hoursText(start: string | null, end: string | null, language: string): string {
  return start && end ? `${clock(start, language)} – ${clock(end, language)}` : ''
}

export const SHIFT_TONE = {
  early: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  day: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
} as const

export function ShiftIcon({ shift, size = 24, className }: { shift: Shift; size?: 20 | 24 | 26; className?: string }) {
  const Icon = shift.tone === 'morning' ? Sunrise : Sun
  const box = size === 20 ? 'h-5 w-5' : size === 24 ? 'h-6 w-6' : 'h-6.5 w-6.5'
  return (
    <span
      role="img"
      aria-label={shift.name}
      title={shift.name}
      className={cn('grid flex-none place-items-center rounded-full', box, shift.tone === 'morning' ? SHIFT_TONE.early : SHIFT_TONE.day, className)}
    >
      <Icon className={size === 20 ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={2} aria-hidden="true" />
    </span>
  )
}

/** Where a class's chip goes: its classroom when it has one, else the grade's classrooms with every subject (#1069). */
export const groupLink = (group: ClassGroup, grade: string) =>
  group.sectionIds.length === 1 ? { to: classroomHref(group.sectionIds[0]!) } : { to: '/academics/classrooms', search: { grade } }

/** A class: its letter and students; a dot when a classroom of it has no class teacher. */
export function Bubble({
  classroom,
  link,
  size = 'desk',
}: {
  classroom: { short: string; name: string; students: number; hasTeacher: boolean; uneven?: boolean }
  link?: { to: string; search?: Record<string, string> }
  size?: 'desk' | 'phone'
}) {
  const { k, n } = useClassesText()
  const label = [k('bubble.label', { name: classroom.name, count: classroom.students, n: n(classroom.students) }), !classroom.hasTeacher && k('bubble.noTeacher'), classroom.uneven && k('bubble.uneven')]
    .filter(Boolean)
    .join(', ')
  const desk = size === 'desk'
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          // A pill that grows with the label, so NA2, LKG or UKG never runs into the count (#1069).
          'grid flex-none place-items-center rounded-full bg-[rgb(var(--background-secondary))] font-bold text-[rgb(var(--text-primary))] shadow-[0_0_0_1px_rgb(var(--border-primary)/0.35)]',
          desk ? 'h-5 min-w-5 px-1 text-xs' : 'h-4.5 min-w-4.5 px-0.75 text-2xs',
        )}
      >
        {classroom.short}
      </span>
      <span aria-hidden="true">{n(classroom.students)}</span>
      {!classroom.hasTeacher && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute rounded-full border-2 border-[rgb(var(--background-secondary))] bg-[rgb(var(--state-warning-mark))]',
            desk ? '-right-0.75 -top-0.75 h-2.5 w-2.5' : '-right-0.5 -top-0.5 h-2 w-2 border-[1.5px]',
          )}
        />
      )}
    </>
  )
  const cls = cn(
    'relative inline-flex items-center gap-1 rounded-full bg-[rgb(var(--background-tertiary))] tabular-nums text-xs text-[rgb(var(--text-secondary))]',
    desk ? 'h-7 pl-1 pr-2.25' : 'h-6 pl-0.75 pr-1.75',
  )
  if (!desk || !link) {
    return (
      <span className={cls} aria-label={label} title={label} role="img">
        {body}
      </span>
    )
  }
  return (
    <Link to={link.to} search={link.search as never} aria-label={label} title={label} className={cn(cls, focusRing)}>
      {body}
    </Link>
  )
}

export function StageIcon({ stage, size = 'desk' }: { stage: Stage; size?: 'desk' | 'phone' }) {
  const Icon = stage.icon
  return (
    <span
      aria-hidden="true"
      className={cn('grid flex-none place-items-center', STAGE_TONE[stage.tone], size === 'desk' ? 'h-6.5 w-6.5 rounded-lg' : 'h-5.5 w-5.5 rounded-md')}
    >
      <Icon className={size === 'desk' ? 'h-4 w-4' : 'h-3.25 w-3.25'} strokeWidth={2} />
    </span>
  )
}

/** "Playgroup to UKG", or the one name. */
export function stageSpan(names: readonly string[], k: (key: string, values?: Record<string, unknown>) => string): string {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]!
  return k('stageSpan', { first: names[0], last: names[names.length - 1] })
}

/**
 * Why a save failed. A refused shift names the bell that already has the
 * grade and links to it; a reporting-band overlap can be kept on purpose.
 */
export function SaveError({ error, onConfirmOverlap }: { error: unknown; onConfirmOverlap?: () => void }) {
  const { t } = useTranslation(['scheduling', 'settings'])
  const { k } = useClassesText()
  if (!error) return null
  const code = readDomainCode(error)
  if (code === 'GRADE_BAND_OVERLAP') {
    return (
      <InlineAlert variant="warning">
        <span className="flex flex-col items-start gap-2">
          <span>{k('errors.bandOverlap')}</span>
          {onConfirmOverlap && (
            <Button type="button" size="sm" variant="secondary" className="min-h-11" onClick={onConfirmOverlap}>
              {k('errors.keepBoth')}
            </Button>
          )}
        </span>
      </InlineAlert>
    )
  }
  const url = String((error as { config?: { url?: string } })?.config?.url ?? '')
  if (url.includes('bell-schedules') || code?.startsWith('BELL_')) {
    const e = schedulingErrorKey(error)
    return (
      <InlineAlert variant="danger">
        <span>
          {e.message ?? t(e.key, e.values)}
          {e.link && (
            <>
              {' '}
              <Link to={SCHOOL_DAY_HREF} search={bellSearch(e.link.bellScheduleId) as never} className={cn('font-semibold text-[rgb(var(--tint-ink))] underline', focusRing)}>
                {k('errors.openBell')}
              </Link>
            </>
          )}
        </span>
      </InlineAlert>
    )
  }
  const { status } = readApiError(error)
  return (
    <InlineAlert variant="danger">
      {status === undefined ? t('scheduling:errors.network') : serverErrorMessage(error, t as never)}
    </InlineAlert>
  )
}
