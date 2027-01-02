/**
 * One person beside the Staff grid (P3, FS-14 QuickLookCard). Everyone sees
 * the directory facts: classes, work email, here since, and Active in a
 * coarse word. Leaders see Last seen instead, plus
 * today, last seen, the leave taken this year (days by type, never an
 * allowance: the school keeps no leave policy) and the masked mobile (D-19).
 * The foot: Open full page, Record leave for whoever decides leave, Message.
 * Message opens Messages on the Colleagues segment (interactions, "Settled by the kit"); there is no
 * Messages page yet, so the button is drawn and does nothing.
 */
import { shownEmail } from '@edforge/types'
import { useMemo, type ReactNode } from 'react'
import { CalendarPlus, MessageSquare } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { bsOf, localDigits, useSchoolDate } from '@edforge/date-utils'
import { QuickLookCard, QuickLookFacts, Quiet, SideAction } from '@edforge/ui'
import { jobKey, jobWords, joinedSchoolYear, knownHireDate, leaveThisYear, maskMobile, type ActiveWord, type DayWord, type LastSeen, type PersonRow, type StaffCover } from '../../lib/people'
import { useStaffLeaveRequests } from '../../hooks/useStaff'
import { useSchoolDays } from '../../hooks/usePeopleData'
import { useCurrentAcademicYear } from '../../hooks/useAcademicYear'
import { ActiveText, ClassesText, CoverText, DayWordCell, LastSeenText, StaffFace } from './staff-cells'

export interface StaffLeaderFacts {
  /** Today's word; none on a day off. */
  word?: DayWord
  seen: LastSeen
  /** On the Away preset: the kind of absence and when they are back, in place of Today. */
  away?: string
  /** Beside Away: who has their classes today. */
  cover?: StaffCover
  /** Mark in, while nobody has marked them today. */
  markIn?: ReactNode
}

export function StaffQuickLook({
  row,
  today,
  leader,
  active,
  classesKnown = true,
  onClose,
  onOpen,
  onRecordLeave,
  offline = false,
}: {
  row: PersonRow
  today: string
  /** Today and last seen for a leader; absent for a colleague, who sees the directory only (D-19). */
  leader?: StaffLeaderFacts
  /** A colleague's presence in a coarse word (R-64); a leader reads Last seen instead. */
  active?: ActiveWord
  classesKnown?: boolean
  onClose: () => void
  onOpen: () => void
  /** Whoever decides leave (manage:staff). */
  onRecordLeave?: () => void
  /** Offline, what would write is dimmed and held. */
  offline?: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const { calendar } = useSchoolDate()
  const n = (v: number) => localDigits(v, i18n.language)
  const schoolId = row.staff.primarySchoolId
  const schoolDays = useSchoolDays(schoolId)
  const year = useCurrentAcademicYear(schoolId, !!leader).data
  const leaveQuery = useStaffLeaveRequests(leader ? row.id : undefined)
  const leave = useMemo(() => {
    if (!leader || !leaveQuery.data || !year?.startDate) return null
    return leaveThisYear(leaveQuery.data, { from: year.startDate.slice(0, 10), to: (year.endDate ?? today).slice(0, 10), today, schoolDays })
  }, [leader, leaveQuery.data, year?.startDate, year?.endDate, today, schoolDays])

  const email = shownEmail(row.staff.email)
  const job = jobWords(t(jobKey(row.staff.role), { defaultValue: row.staff.role }), row.staff.title, row.staff.role)
  const hired = knownHireDate(row.staff)
  const hiredYear = hired ? (calendar === 'bikram_sambat' ? bsOf(hired)?.year : undefined) ?? Number(hired.slice(0, 4)) : undefined
  // A leader has the school year loaded, so "Here since" names the year they joined in ("2019–20").
  const joined = hired && calendar !== 'bikram_sambat' ? joinedSchoolYear(hired, year) : undefined
  const since = joined ? `${n(joined)}–${n(joined + 1).slice(-2)}` : hiredYear ? n(hiredYear) : undefined
  const years = hired ? Math.floor((Date.parse(today) - Date.parse(hired)) / (365.25 * 86_400_000)) : 0
  const mobile = maskMobile(row.staff.phone)

  const facts = [
    { term: t('staffDir.look.classes'), value: <ClassesText row={row} known={classesKnown} className="text-text-primary" /> },
    ...(email ? [{ term: t('staffDir.look.email'), value: <span className="break-all">{email}</span> }] : []),
    ...(since
      ? [{ term: t('staffDir.look.since'), value: `${since} ${years > 0 ? t('staffDir.look.years', { count: years, n: n(years) }) : t('staffDir.look.thisYear')}` }]
      : []),
    ...(!leader && active ? [{ term: t('staffDir.look.active'), value: <ActiveText word={active} /> }] : []),
    ...(leader
      ? [
          ...(leader.away
            ? [
                { term: t('staffDir.look.away'), value: leader.away },
                ...(leader.cover && (leader.cover.teaches || leader.cover.hasClassrooms !== undefined) ? [{ term: t('staffDir.look.goesTo'), value: <CoverText cover={leader.cover} plain /> }] : []),
              ]
            : leader.word ? [
                {
                  term: t('staffDir.look.today'),
                  value: (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <DayWordCell row={row} word={leader.word} />
                      {leader.markIn}
                    </span>
                  ),
                },
              ] : []),
          { term: t('staffDir.look.seen'), value: <LastSeenText seen={leader.seen} name={row.name} /> },
          // The frame leaves the year's leave out of the Away quick look, and where none is taken or ahead.
          ...(leader.away || (!leaveQuery.isError && leave && leave.taken === 0 && leave.ahead === 0) ? [] : [
            {
              term: t('staffDir.look.leave'),
              value: leaveQuery.isError ? (
                <Quiet>{t('staffDir.look.leaveUnknown')}</Quiet>
              ) : !leave ? (
                <Quiet>…</Quiet>
              ) : (
                [leave.taken > 0 && t('staffDir.look.taken', { count: leave.taken, n: n(leave.taken) }), leave.ahead > 0 && t('staffDir.look.ahead', { count: leave.ahead, n: n(leave.ahead) })]
                  .filter(Boolean)
                  .join(' · ')
              ),
            },
          ]),
          ...(mobile ? [{ term: t('staffDir.look.mobile'), value: <span className="tabular-nums">{localDigits(mobile, i18n.language)}</span> }] : []),
        ]
      : []),
  ]

  return (
    <QuickLookCard
      recordId={row.id}
      label={t('staffLook.label')}
      closeLabel={t('staffLook.close')}
      face={<StaffFace row={row} on={leader ? leader.seen.kind === 'now' : active === 'now'} size="lg" />}
      title={row.name}
      sub={job}
      onClose={onClose}
      record={{ label: t('staffDir.look.open'), href: `/people/staff/${encodeURIComponent(row.id)}`, onOpen }}
      actions={
        <fieldset disabled={offline} className="contents disabled:[&_button]:opacity-45">
          {onRecordLeave && (
            <SideAction icon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />} onPress={onRecordLeave}>
              {t('staffDir.look.record')}
            </SideAction>
          )}
          <SideAction icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}>{t('staffDir.look.message')}</SideAction>
        </fieldset>
      }
    >
      <QuickLookFacts facts={facts} />
    </QuickLookCard>
  )
}
