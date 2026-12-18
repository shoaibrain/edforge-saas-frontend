/**
 * One person's month beside the table (P12, FS-14 QuickLookCard): each late
 * day with its time, each absence with its note, leave days by type, and
 * Message. Only what the register and approved leave hold: no allowances.
 */
import { shownEmail } from '@edforge/types'
import { MessageSquare } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, periodClockLabel, useSchoolDate } from '@edforge/date-utils'
import { QuickLookCard, QuickLookFacts, Quiet, SideAction } from '@edforge/ui'
import { jobKey, leaveTypeKey, type MonthPerson } from '../../lib/people'
import { StaffFace } from '../staff-list/staff-cells'

const Lines = ({ items }: { items: string[] }) => (
  <>
    {items.map((l) => (
      <span key={l} className="block">
        {l}
      </span>
    ))}
  </>
)

export function AttendanceQuickLook({ person, schoolDays, archetype, onClose, onOpen }: { person: MonthPerson; schoolDays: number; archetype: string | null; onClose: () => void; onOpen: () => void }) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const n = (v: number) => localDigits(v, i18n.language)
  const { row } = person
  const email = shownEmail(row.staff.email)
  const job = [t(jobKey(row.staff.role), { defaultValue: row.staff.role }), row.staff.title].filter(Boolean).join(' · ')
  const none = <Quiet>{t('attendanceMonth.look.none')}</Quiet>

  const late = person.days.filter((d) => d.mark === 'late').map((d) => (d.at ? t('attendanceMonth.look.lateOn', { date: format(d.day, 'monthDay'), time: periodClockLabel(d.at, i18n.language) }) : format(d.day, 'monthDay')))
  const absent = person.days.filter((d) => d.mark === 'absent').map((d) => (d.note ? t('attendanceMonth.look.absentNote', { date: format(d.day, 'monthDay'), note: d.note }) : format(d.day, 'monthDay')))
  const byType = new Map<string, number>()
  for (const d of person.days) if (d.mark === 'leave') byType.set(d.leaveType ?? '', (byType.get(d.leaveType ?? '') ?? 0) + 1)
  const leave = [...byType].map(([type, count]) => `${type ? t(leaveTypeKey(type, archetype)) : t('attendanceMonth.look.leave')}: ${t('attendanceMonth.look.leaveDays', { count, n: n(count) })}`)

  const facts = [
    { term: t('attendanceMonth.look.in'), value: t('attendanceMonth.look.inValue', { count: schoolDays, n: n(person.inDays), of: n(schoolDays) }) },
    { term: t('attendanceMonth.look.late'), value: late.length ? <Lines items={late} /> : none },
    { term: t('attendanceMonth.look.absent'), value: absent.length ? <Lines items={absent} /> : none },
    { term: t('attendanceMonth.look.leave'), value: leave.length ? <Lines items={leave} /> : none },
  ]

  return (
    <QuickLookCard
      recordId={row.id}
      label={t('staffLook.label')}
      closeLabel={t('staffLook.close')}
      face={<StaffFace row={row} size="lg" />}
      title={row.name}
      sub={job}
      onClose={onClose}
      record={{ label: t('staffDir.look.open'), href: `/people/staff/${encodeURIComponent(row.id)}`, onOpen }}
      actions={
        email && (
          <SideAction icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />} href={`mailto:${email}`}>
            {t('staffDir.look.message')}
          </SideAction>
        )
      }
    >
      <QuickLookFacts facts={facts} />
    </QuickLookCard>
  )
}
