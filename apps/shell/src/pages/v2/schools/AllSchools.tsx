/**
 * The organization admin's page across two to ten schools (design
 * shell/schools/all-schools): one sentence about the group, the school that
 * needs them first and why, then every school on one row. Each school's
 * figures are the reads its own Today makes.
 *
 * A school still being set up keeps its row, says so, and stays out of the group's
 * figures. Adding and managing schools are the school switcher's.
 *
 * Not drawn, for want of a read across schools: "Also waiting" (leave and
 * forms waiting at each school).
 */
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useCanAccess } from '@edforge/abac'
import { Button, ErrorState, OfflineBanner, OverviewSection, SkeletonRows, SkeletonStatus, MobilePageFrame, useIsPhone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits, schoolToday } from '@edforge/date-utils'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { useSchoolPulses } from '../../../hooks/useSchoolPulses'
import { useSettings } from '../../../lib/shell-context'
import { useWholeMoney } from '../../../components/home/phone/hooks'
import { Monogram } from '../../../components/layout/SchoolSwitcher'
import { shortNames } from '../../../components/schools/hub'
import { logoOf } from '../../../lib/school-logo'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { useTermName } from '../today/useTermName'
import { byNeed, furthestBehind, groupFigures, openClasses } from './model'

export function AllSchools() {
  const { t, i18n } = useTranslation('dashboard')
  const phone = useIsPhone()
  const navigate = useNavigate()
  const queries = useQueryClient()
  const money = useWholeMoney()
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const { schools, activeSchoolId, isLoading, choose } = useSchoolChoices()
  const canSeeMoney = useCanAccess('billing')
  const ids = useMemo(() => schools.map((s) => s.id), [schools])
  const seen = useMemo(() => new Set(ids), [ids])
  const pulses = useSchoolPulses(ids, seen, canSeeMoney)
  const term = useTermName(activeSchoolId ?? ids[0] ?? '', today, { canRead: ids.length > 0 })
  const num = (n: number) => localDigits(n.toLocaleString('en-US'), i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`allSchools.${key}`, o)

  const names = shortNames(schools.map((s) => s.name))
  const short = new Map(schools.map((s, i) => [s.id, names[i]!]))
  const rows = byNeed(schools.map((s) => ({ id: s.id, name: s.name, school: s, pulse: pulses[s.id] })))
  const settled = !isLoading && rows.every((r) => r.pulse?.settled)
  const settingUp = (r: (typeof rows)[number]) => r.school.status === 'setup'
  const running = rows.filter((r) => !settingUp(r))
  const { students, money: fees } = running.length > 0 ? groupFigures(running) : { students: null, money: null }
  const first = settled && openClasses(running[0]?.pulse) > 0 ? running[0] : null
  const unread = settled ? running.filter((r) => r.pulse?.today.status === 'failed').length : 0

  const open = (schoolId: string, to: '/home' | '/academics/attendance') => {
    choose(schoolId)
    void navigate({ to: to as never })
  }

  const page = (
    <div data-page="all-schools" className={phone ? undefined : 'mx-auto w-full max-w-6xl px-2'}>
      <PageTitle title={k('title')} line={[longDay(today), term].filter(Boolean).join(' · ')} />
      <OfflineBanner className="mb-3 rounded-xl" />

      {!settled ? (
        <SkeletonStatus>
          <SkeletonRows rows={schools.length || 3} />
        </SkeletonStatus>
      ) : (
        <>
          {(students || fees) && (
            <p className="m-0 mb-5 text-base leading-6 text-text-secondary">
              {students && <span><b className="font-semibold text-text-primary">{k('inOf', { in: num(students.in), all: num(students.enrolled) })}</b> {k('across', { count: running.length, n: num(running.length) })}</span>}
              {students && fees && ' · '}
              {fees && <span><b className="font-semibold text-text-primary">{money(fees.collected)}</b> {k('collected', { billed: money(fees.billed), rate: num(Math.round((fees.collected / fees.billed) * 100)) })}</span>}
            </p>
          )}
          {unread > 0 && <ErrorState size="inline" title={k('unread', { count: unread, n: num(unread) })} onRetry={() => void queries.refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' })} />}

          {first && (
            <section aria-labelledby="needs-first" className="mb-6">
              <h2 id="needs-first" className="ef-display m-0 text-2xl font-semibold leading-8">{k('first', { school: short.get(first.id) ?? first.name })}</h2>
              <p className="mb-4 mt-2 max-w-2xl text-base leading-6 text-text-secondary">
                {[
                  k('notTaken', { count: openClasses(first.pulse), n: num(openClasses(first.pulse)) }),
                  furthestBehind(first, running) ? k('behind', { school: short.get(first.id) ?? first.name, rate: num(Math.round(first.pulse!.money!.rate!)) }) : '',
                ].filter(Boolean).join(' ')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="filled" onClick={() => open(first.id, '/academics/attendance')}>
                  {k('see', { count: openClasses(first.pulse), n: num(openClasses(first.pulse)), school: short.get(first.id) ?? first.name })}
                </Button>
                <Button variant="plain" onClick={() => open(first.id, '/home')}>{k('openToday', { school: short.get(first.id) ?? first.name })}</Button>
              </div>
            </section>
          )}

          <OverviewSection
            title={k('schools')}
            rows={rows.map((r) => {
              const rate = r.pulse?.today.rate
              const paid = r.pulse?.money?.rate
              const waiting = openClasses(r.pulse)
              const figure = (value: number | null | undefined, label: string) => (
                <span className="w-24 flex-none text-right">
                  <span className="block text-base font-semibold tabular-nums leading-5.5">{value == null ? '–' : `${num(Math.round(value))}%`}</span>
                  <span className="block text-xs leading-4 text-text-secondary">{label}</span>
                </span>
              )
              return {
                key: r.id,
                lead: <Monogram name={r.name} logoUrl={logoOf(r.school)} className="border-0 bg-[rgb(var(--background-tertiary))]" />,
                title: r.name,
                sub: [r.school.address?.city, r.pulse?.studentsInYear != null ? k('students', { count: r.pulse.studentsInYear, n: num(r.pulse.studentsInYear) }) : ''].filter(Boolean).join(' · '),
                value: phone ? (settingUp(r) ? k('settingUp') : undefined) : (
                  <span className="flex items-center gap-4">
                    {figure(rate, k('inToday'))}
                    {canSeeMoney && figure(paid, k('paid'))}
                    <span className="w-40 flex-none text-right text-sm text-text-secondary">{settingUp(r) ? k('settingUp') : waiting > 0 ? k('notMarked', { count: waiting, n: num(waiting) }) : r.pulse?.today.status === 'ready' && r.pulse.today.total > 0 ? k('allMarked') : ''}</span>
                  </span>
                ),
                onSelect: () => open(r.id, '/home'),
              }
            })}
          />
        </>
      )}
    </div>
  )
  // A phone's title is the top bar's, a tab root with no way back.
  return phone ? <MobilePageFrame chrome="root" title={k('title')}>{page}</MobilePageFrame> : page
}
