/**
 * The profile's head, as on the canvas: a large avatar, the name, "Job ·
 * Subject · ID · since <date>, <tenure>", today and how they work; Message
 * and Record leave as tonal tiles and the rest in a ⋯ menu; then the four
 * set-up steps as white cards, the login card carrying its own action.
 */
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { CalendarPlus, Check, KeyRound, MoreHorizontal, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { cn } from '@edforge/ui'
import { jobKey, knownHireDate, staffCode, teaches, type PersonRow, type Readiness } from '../../lib/people'
import { daysAgo } from '../staff-list/quick-action'
import { Chip, TodayChip } from '../people-ui/parts'
import { TileButton } from '../people-ui/kit'
import { SOFT } from '../people-ui/tones'

const FACTS: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

function tenure(from: string, to: string): { y: number; m: number } {
  const a = new Date(`${from.slice(0, 10)}T00:00:00Z`)
  const b = new Date(`${to.slice(0, 10)}T00:00:00Z`)
  const months = Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0))
  return { y: Math.floor(months / 12), m: months % 12 }
}

export interface ProfileMenuItem {
  label: string
  onClick: () => void
  danger?: boolean
}

/** "phone and date of birth", in the reader's language. */
function listOf(items: string[], language: string | undefined): string {
  try {
    return new Intl.ListFormat(language?.startsWith('ne') ? 'ne' : 'en', { type: 'conjunction' }).format(items)
  } catch {
    return items.join(', ')
  }
}

export function ProfileHeader({ row, schoolName, today, onFact, factLeads, onLoginAction, onRecordLeave, menu }: {
  row: PersonRow
  schoolName?: string
  today: string
  onFact?: (fact: keyof Readiness) => void
  /** Whether a fact's card leads anywhere for this viewer; one that doesn't is plain text, not a dead button. */
  factLeads?: (fact: keyof Readiness) => boolean
  /** Give login or send the invite again, from the login card. */
  onLoginAction?: () => void
  onRecordLeave?: () => void
  menu: ProfileMenuItem[]
}) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const n = (v: number) => localDigits(v, i18n.language)
  const s = row.staff
  const job = t(jobKey(s.role), { defaultValue: s.role })
  const facts = FACTS.filter((k) => row.readiness[k] !== null)
  const hired = knownHireDate(s)
  const ten = hired ? tenure(hired, today) : null
  const tenureText = ten ? [ten.y > 0 && t('staffLook.years', { count: ten.y, n: n(ten.y) }), (ten.m > 0 || ten.y === 0) && t('staffLook.months', { count: ten.m, n: n(ten.m) })].filter(Boolean).join(' ') : ''

  const factText = (k: keyof Readiness): string => {
    const done = !!row.readiness[k]
    if (k === 'job') return done ? (schoolName ? t('profile.card.job.done', { job, school: schoolName }) : t('profile.fact.job.done')) : t('profile.card.job.missing')
    if (k === 'login') {
      if (row.login === 'invited') return row.account?.lastInvitedAt ? t('profile.card.login.invited', { when: daysAgo(t, row.account.lastInvitedAt, today, i18n.language) }) : t('profile.card.login.invitedNoDate')
      return t(`profile.card.login.${row.login === 'unknown' ? 'none' : row.login}`)
    }
    if (k === 'classrooms') {
      const c = row.teaching.classrooms.length
      if (!c) return t('profile.card.classrooms.missing')
      return row.teaching.students ? t('profile.card.classrooms.done', { n: n(c), students: n(row.teaching.students) }) : t('profile.card.classrooms.doneNoStudents', { n: n(c) })
    }
    if (done) return t('profile.card.record.done')
    const pieces = [!s.phone && 'phone', !s.birthDate && 'dob', !s.staffUniqueId && 'id'].filter((x): x is string => !!x).map((p) => t(`profile.card.record.piece.${p}`))
    return pieces.length ? t('profile.card.record.missingWhat', { what: listOf(pieces, i18n.language) }) : t('profile.card.record.missing')
  }

  return (
    <header className="flex flex-col gap-4 rounded-2xl bg-[rgb(var(--area-people-soft)/0.55)] p-5">
      <div className="flex flex-wrap items-start gap-4">
        <StaffAvatar decorative name={row.name || '?'} size="xl" className="h-18 w-18 rounded-2xl text-xl" staffId={row.id} photoUrl={row.staff.photoUrl} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{row.name}</h1>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
            {[job, teaches(s.role) ? s.title : undefined].filter(Boolean).join(' · ')}
            {staffCode(s) && <> · <b className="font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">{staffCode(s)}</b></>}
            {hired && <> · {t('profile.since', { date: format(hired, 'medium'), tenure: tenureText })}</>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {row.today.kind !== 'working' && <TodayChip today={row.today} joined />}
            {s.employmentType && <Chip tone="neutral" className="bg-transparent shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">{t(`profile.works.${s.employmentType}`, { defaultValue: s.employmentType })}</Chip>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.email && <TileButton icon={<Send />} href={`mailto:${s.email}`}>{t('profile.message')}</TileButton>}
          {onRecordLeave && row.onStaff && <TileButton icon={<CalendarPlus />} onClick={onRecordLeave}>{t('profile.record')}</TileButton>}
          {menu.length > 0 && (
            <Menu as="div" className="relative">
              <MenuButton aria-label={t('profile.more')} className={cn('grid h-10 w-10 place-items-center rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', FOCUS)}>
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </MenuButton>
              <MenuItems anchor="bottom end" className="z-40 mt-1 min-w-48 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-1 shadow-lg focus:outline-none">
                {menu.map((m) => (
                  <MenuItem key={m.label}>
                    <button
                      type="button"
                      onClick={m.onClick}
                      className={cn('block w-full rounded-lg px-3 py-2 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))]', m.danger ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}
                    >
                      {m.label}
                    </button>
                  </MenuItem>
                ))}
              </MenuItems>
            </Menu>
          )}
        </div>
      </div>
      {facts.length > 0 && (
        <ol className={cn('grid grid-cols-1 gap-2 sm:grid-cols-2', facts.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3')} aria-label={t('profile.readiness', { ready: n(row.ready), of: n(row.readyOf) })}>
          {facts.map((k) => {
            const done = !!row.readiness[k]
            const loginAct = k === 'login' && onLoginAction && (row.login === 'invited' || row.login === 'none')
            const body = (
              <>
                <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full', done ? SOFT.success : 'text-[rgb(var(--state-warning-fg))] shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-border))]')} aria-hidden="true">
                  {done ? <Check className="h-4 w-4" strokeWidth={2.5} /> : k === 'login' ? <KeyRound className="h-3.5 w-3.5" /> : null}
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                  <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t(`profile.card.${k}.title`)}</b>
                  <span className={cn('truncate text-xs', done ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--state-warning-fg))]')}>{factText(k)}</span>
                </span>
              </>
            )
            return (
              <li key={k} className="flex min-h-14 items-center gap-3 rounded-xl bg-[rgb(var(--background-secondary)/0.85)] px-3.5 py-2.5">
                {!done && !loginAct && onFact && (factLeads?.(k) ?? true) ? (
                  <button type="button" onClick={() => onFact(k)} className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left hover:underline', FOCUS)}>{body}</button>
                ) : (
                  <span className="flex min-w-0 flex-1 items-center gap-3">{body}</span>
                )}
                {loginAct && (
                  <button type="button" onClick={onLoginAction} className={cn('h-8 shrink-0 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', FOCUS)}>
                    {row.login === 'invited' ? t('profile.card.sendAgain') : t('profile.card.give')}
                  </button>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </header>
  )
}
