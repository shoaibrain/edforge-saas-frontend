/**
 * The profile's head (staff-profile screen): the face, the name, "Job ·
 * Department", how long they have been here (or when they left), and today's
 * word for whoever may see it. Actions sit at its end on wider screens; a
 * phone takes them in the row under it.
 */
import { useRef, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { StatusWord, useIsPhone, useShellScrollPart } from '@edforge/ui'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { hereSince, jobKey, jobWords, knownHireDate, teaches, yearIn, type PersonRow } from '../../lib/people'

export function ProfileHead({ row, today, word, actions }: {
  row: PersonRow
  today: string
  /** Today's word: leaders and the person only (D-19). */
  word?: ReactNode
  actions?: ReactNode
}) {
  const { t, i18n } = useTranslation('people')
  const { calendar, format } = useSchoolDate()
  const phone = useIsPhone()
  const title = useRef<HTMLHeadingElement>(null)
  useShellScrollPart('title', title, phone)
  const n = (v: number) => localDigits(v, i18n.language)
  const s = row.staff
  const job = [jobWords(t(jobKey(s.role), { defaultValue: s.role }), teaches(s.role) ? s.title : undefined), s.departmentName].filter(Boolean).join(' · ')
  const left = row.today.kind === 'left'
  const hired = knownHireDate(s)
  const ended = row.today.kind === 'left' ? row.today.on?.slice(0, 10) : undefined
  let since: string | undefined
  if (left) {
    since = ended
      ? hired
        ? t('profile.head.leftSpan', { from: n(yearIn(hired, calendar)), to: n(yearIn(ended, calendar)), date: format(ended, 'medium') })
        : t('profile.head.leftOn', { date: format(ended, 'medium') })
      : undefined
  } else if (hired) {
    const here = hereSince(hired, today, calendar)
    since = here.years > 0 ? t('profile.head.since', { year: n(here.year), count: here.years, n: n(here.years) }) : t('profile.head.sinceThisYear', { year: n(here.year) })
  }

  return (
    <header className="flex flex-wrap items-center gap-5 pb-2 phone:gap-4" data-clarity-mask="true">
      <StaffAvatar decorative name={row.name || '?'} size="xl" className="h-18 w-18 text-xl" staffId={row.id} photoUrl={s.photoUrl} />
      <div className="min-w-55 flex-1">
        <h1 ref={title} className="m-0 font-display text-3xl font-bold leading-tight text-[rgb(var(--text-primary))] phone:text-2xl">
          {row.name}
        </h1>
        <p className="m-0 mt-1 text-base text-[rgb(var(--text-secondary))]">{job}</p>
        {since && <p className="m-0 mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{since}</p>}
        {left ? (
          <span className="mt-2 inline-flex">
            <StatusWord tone="neutral" label={t('profile.head.left')} />
          </span>
        ) : (
          word && <span className="mt-2 inline-flex">{word}</span>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
