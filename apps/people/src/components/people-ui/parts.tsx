/**
 * The small pieces every People screen draws the same way: a person cell, the
 * readiness dots, the today and login chips, tonal buttons and crayon tiles.
 * Colour always means something here: a state, an area or a leave type.
 */
import type { ReactNode } from 'react'
import { Avatar, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import type { LeaveHue, Login, PersonRow, Readiness, Today } from '../../lib/people'
import { SOFT, type Hue } from './tones'
import { addDays, jobKey, leaveHue, leaveTypeKey, teaches } from '../../lib/people'
import { useActiveSchoolId } from '../../stores/app.store'
import { useSchoolDays } from '../../hooks/usePeopleData'

/** The first school day after `end`. */
function backOn(end: string, schoolDays: readonly number[]): string {
  let d = addDays(end, 1)
  for (let i = 0; i < 7 && !schoolDays.includes(new Date(`${d}T00:00:00Z`).getUTCDay()); i += 1) d = addDays(d, 1)
  return d
}

export function Chip({ hue, children, className }: { hue: Hue | 'muted'; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-semibold', SOFT[hue], className)}>{children}</span>
}

/** A crayon icon tile; the glyph is about 55% of the tile. */
export function Tile({ hue, size = 'md', children }: { hue: Hue | 'muted'; size?: 'sm' | 'md' | 'lg'; children: ReactNode }) {
  const box = size === 'sm' ? 'h-7 w-7 rounded-lg [&_svg]:h-4 [&_svg]:w-4' : size === 'lg' ? 'h-12 w-12 rounded-2xl [&_svg]:h-6 [&_svg]:w-6' : 'h-9 w-9 rounded-xl [&_svg]:h-4.5 [&_svg]:w-4.5'
  return <span className={cn('grid shrink-0 place-items-center', box, SOFT[hue])} aria-hidden="true">{children}</span>
}

/** Avatar, name, then "Job · Subject" (or the job title). The staff ID shows only when two people share a name. */
export function PersonCell({ row, size = 'md', sub }: { row: Pick<PersonRow, 'id' | 'name' | 'sameName' | 'staff'>; size?: 'sm' | 'md' | 'lg'; sub?: ReactNode }) {
  const { t } = useTranslation('people')
  const job = t(jobKey(row.staff.role), { defaultValue: row.staff.role })
  const line = sub ?? (teaches(row.staff.role) ? [job, row.staff.title].filter(Boolean).join(' · ') : row.staff.title || job)
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={row.name || '?'} src={avatarUrl('staff', row.id)} size={size} />
      <span className="min-w-0">
        <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{row.name}</b>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-[rgb(var(--text-tertiary))]">
          <span className="truncate">{line}</span>
          {row.sameName > 0 && <span className="shrink-0 font-mono">{row.staff.staffUniqueId}</span>}
        </span>
      </span>
    </span>
  )
}

const READY_ORDER: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']

/** Done = filled teal; missing = hollow gold-ink ring; the count is always printed beside them. */
export function ReadyDots({ row }: { row: Pick<PersonRow, 'readiness' | 'ready' | 'readyOf'> }) {
  const { t } = useTranslation('people')
  const facts = READY_ORDER.filter((k) => row.readiness[k] !== null)
  const label = t('ready.label', {
    ready: row.ready,
    of: row.readyOf,
    missing: facts.filter((k) => !row.readiness[k]).map((k) => t(`ready.fact.${k}`)).join(', ') || t('ready.none'),
  })
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={label}>
      <span className="flex gap-1" aria-hidden="true">
        {facts.map((k) => (
          <i
            key={k}
            className={cn(
              'block h-2.5 w-2.5 rounded-full',
              row.readiness[k] ? 'bg-[rgb(var(--crayon-teal))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold-ink))]',
            )}
          />
        ))}
      </span>
      <b className="text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]" aria-hidden="true">
        {t('ready.count', { ready: row.ready, of: row.readyOf })}
      </b>
    </span>
  )
}

const LEAVE_CHIP: Record<LeaveHue, Hue | 'muted'> = { orange: 'orange', blue: 'blue', gold: 'gold', violet: 'violet', teal: 'teal', muted: 'muted' }

/** Plain "Working" for most people; a chip only for exceptions. */
export function TodayChip({ today, compact = false, joined = false }: { today: Today; compact?: boolean; joined?: boolean }) {
  const { t } = useTranslation('people')
  const archetype = useTenantContext().archetype ?? null
  const { format } = useSchoolDate()
  const now = useSchoolToday()
  const schoolDays = useSchoolDays(useActiveSchoolId())
  /** "Sun 14" within the week, "1 Poush" further out. */
  const back = (end: string) => {
    const d = backOn(end, schoolDays)
    const day = format(d, 'monthDay')
    if ((Date.parse(d) - Date.parse(now)) / 86_400_000 > 6) return day
    return `${format(d, 'weekday').split(',')[0].slice(0, 3)} ${day.split(' ')[0]}`
  }
  switch (today.kind) {
    case 'working':
      return <span className="text-sm text-[rgb(var(--text-secondary))]">{t('today.working')}</span>
    case 'leave':
    case 'long': {
      const hue = today.kind === 'long' ? 'violet' : LEAVE_CHIP[leaveHue(today.leave.leaveType)]
      const label = today.kind === 'long' ? t('today.longLeave') : t(leaveTypeKey(today.leave.leaveType, archetype))
      const word = today.kind === 'leave' && today.half ? t('today.halfDay', { what: label }) : label
      const end = today.leave.endDate.slice(0, 10)
      if (joined) return <Chip hue={hue}>{word} · {end <= now ? t('today.endsToday') : t('today.back', { date: back(end) })}</Chip>
      return (
        <span className="flex flex-col items-start gap-0.5">
          <Chip hue={hue}>{word}</Chip>
          {!compact && <span className="text-xs text-[rgb(var(--text-tertiary))]">{today.leave.endDate.slice(0, 10) <= now ? t('today.endsToday') : t('today.back', { date: back(today.leave.endDate.slice(0, 10)) })}</span>}
        </span>
      )
    }
    case 'suspended':
      return <Chip hue="red">{t('today.suspended')}</Chip>
    case 'left':
      return (
        <span className="flex flex-col items-start gap-0.5">
          <Chip hue="muted">{t(`today.left.${today.status}`)}</Chip>
          {!compact && today.on && <span className="text-xs text-[rgb(var(--text-tertiary))]">{format(today.on, 'monthDay')}</span>}
        </span>
      )
  }
}

const LOGIN_HUE: Record<Login, Hue | 'muted'> = { active: 'teal', invited: 'blue', none: 'muted', disabled: 'red', unknown: 'muted' }

export function LoginChip({ login }: { login: Login }) {
  const { t } = useTranslation('people')
  return <Chip hue={LOGIN_HUE[login]}>{t(`login.${login}`)}</Chip>
}
