/**
 * The small pieces every People screen draws the same way: a person cell, the
 * readiness dots, the today and login chips and icon tiles. Colour always
 * means something here: a status, or the People area on its own tiles.
 */
import type { ReactNode } from 'react'
import { StaffAvatar } from './StaffAvatar'
import { StatusWord, cn, type StatusWordTone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import type { Login, PersonRow, Readiness, Today } from '../../lib/people'
import { FILL, HOLLOW, SOFT, type Tone } from './tones'
import { jobKey, leaveTypeKey, teaches } from '../../lib/people'
import { useBackLabel } from './back'

export function Chip({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-semibold', SOFT[tone], className)}>{children}</span>
}

/** An icon tile; the glyph is about 55% of the tile. */
export function Tile({ tone, size = 'md', children }: { tone: Tone; size?: 'sm' | 'md' | 'lg'; children: ReactNode }) {
  const box = size === 'sm' ? 'h-7 w-7 rounded-lg [&_svg]:h-4 [&_svg]:w-4' : size === 'lg' ? 'h-12 w-12 rounded-2xl [&_svg]:h-6 [&_svg]:w-6' : 'h-9 w-9 rounded-xl [&_svg]:h-4.5 [&_svg]:w-4.5'
  return <span className={cn('grid shrink-0 place-items-center', box, SOFT[tone])} aria-hidden="true">{children}</span>
}

/** Avatar, name, then "Job · Subject" (or the job title). The staff ID shows only when two people share a name. */
export function PersonCell({ row, size = 'md', sub }: { row: Pick<PersonRow, 'id' | 'name' | 'sameName' | 'staff'>; size?: 'sm' | 'md' | 'lg'; sub?: ReactNode }) {
  const { t } = useTranslation('people')
  const job = t(jobKey(row.staff.role), { defaultValue: row.staff.role })
  const line = sub ?? (teaches(row.staff.role) ? [job, row.staff.title].filter(Boolean).join(' · ') : row.staff.title || job)
  return (
    <span className="flex min-w-0 items-center gap-3">
      <StaffAvatar decorative name={row.name || '?'} size={size} staffId={row.id} photoUrl={row.staff.photoUrl} />
      <span className="min-w-0">
        <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{row.name}</b>{' '}
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-[rgb(var(--text-tertiary))]">
          <span className="truncate">{line}</span>
          {row.sameName > 0 && <span className="shrink-0 font-mono">{row.staff.staffUniqueId}</span>}
        </span>
      </span>
    </span>
  )
}

const READY_ORDER: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']

/** Done = a filled success dot; missing = a hollow warning ring; the count is always printed beside them. */
export function ReadyDots({ row }: { row: Pick<PersonRow, 'readiness' | 'ready' | 'readyOf'> }) {
  const { t, i18n } = useTranslation('people')
  const n = (v: number) => localDigits(v, i18n.language)
  const facts = READY_ORDER.filter((k) => row.readiness[k] !== null)
  const label = t('ready.label', {
    ready: n(row.ready),
    of: n(row.readyOf),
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
              row.readiness[k] ? FILL.success : HOLLOW,
            )}
          />
        ))}
      </span>
      <b className="text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]" aria-hidden="true">
        {t('ready.count', { ready: n(row.ready), of: n(row.readyOf) })}
      </b>
    </span>
  )
}

/** Plain "Working" for most people; a chip only for exceptions. */
export function TodayChip({ today, compact = false, joined = false }: { today: Today; compact?: boolean; joined?: boolean }) {
  const { t } = useTranslation('people')
  const archetype = useTenantContext().archetype ?? null
  const { format } = useSchoolDate()
  const now = useSchoolToday()
  const back = useBackLabel()
  switch (today.kind) {
    case 'working':
      return <span className="text-sm text-[rgb(var(--text-secondary))]">{t('today.working')}</span>
    case 'leave':
    case 'long': {
      const label = today.kind === 'long' ? t('today.longLeave') : t(leaveTypeKey(today.leave.leaveType, archetype))
      const word = today.kind === 'leave' && today.half ? t('today.halfDay', { what: label }) : label
      const end = today.leave.endDate.slice(0, 10)
      if (joined) return <StatusWord tone="neutral" label={`${word} · ${end <= now ? t('today.endsToday') : t('today.back', { date: back(end) })}`} />
      return (
        <span className="flex flex-col items-start gap-0.5">
          <StatusWord tone="neutral" label={word} />
          {!compact && <span className="text-xs text-[rgb(var(--text-tertiary))]">{today.leave.endDate.slice(0, 10) <= now ? t('today.endsToday') : t('today.back', { date: back(today.leave.endDate.slice(0, 10)) })}</span>}
        </span>
      )
    }
    case 'suspended':
      return <StatusWord tone="danger" label={t('today.suspended')} />
    case 'left':
      return (
        <span className="flex flex-col items-start gap-0.5">
          <StatusWord tone="neutral" label={t(`today.left.${today.status}`)} />
          {!compact && today.on && <span className="text-xs text-[rgb(var(--text-tertiary))]">{format(today.on, 'monthDay')}</span>}
        </span>
      )
  }
}

const LOGIN_TONE: Record<Login, StatusWordTone> = { active: 'success', invited: 'neutral', none: 'neutral', disabled: 'danger', unknown: 'neutral' }

export function LoginChip({ login }: { login: Login }) {
  const { t } = useTranslation('people')
  return <StatusWord tone={LOGIN_TONE[login]} label={t(`login.${login}`)} />
}
