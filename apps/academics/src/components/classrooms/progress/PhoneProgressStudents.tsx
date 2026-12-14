/**
 * The Progress section's students on a phone: one row per student with the
 * attendance rate and what needs a look (below the pass mark, marks not
 * entered), tapping through to the student. The marks and register grids
 * stay on larger screens; marks are entered through Record marks.
 */
import { useNavigate, useRouter } from '@tanstack/react-router'
import { Avatar, MobileCardList, MobileCardRow, StatusBadge } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { MarkRow } from '../../../lib/progress'
import type { PeopleRow } from '../../../lib/people-insights'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface PhoneProgressStudentsProps {
  rows: readonly MarkRow[]
  people: ReadonlyMap<string, PeopleRow>
  loading: boolean
  formatNumber: (n: number) => string
  t: Translate
}

export function PhoneProgressStudents({ rows, people, loading, formatNumber, t }: PhoneProgressStudentsProps) {
  const navigate = useNavigate()
  const router = useRouter()
  const shown = rows.filter((r) => !r.left)
  const open = (id: string) => {
    const to = { to: '/students/$studentId', params: { studentId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  return (
    <MobileCardList
      items={shown}
      getKey={(r) => r.studentId}
      state={loading ? 'loading' : shown.length === 0 ? 'empty' : 'ready'}
      empty={{ title: t('classrooms.progress.noStudents') }}
      header={t('classrooms.people.students')}
      renderRow={(r) => {
        const rate = people.get(r.studentId)?.attendance?.rate
        return (
          <MobileCardRow
            leading={<Avatar decorative name={r.name} src={personPicture('student', r.studentId)} size="md" className="ring-0" />}
            title={r.name}
            meta={rate != null ? t('classrooms.phone.attendanceRate', { rate: formatNumber(Math.round(rate)) }) : undefined}
            trailing={
              r.belowPass ? (
                <StatusBadge tone="danger">{t('classrooms.phone.belowPass')}</StatusBadge>
              ) : r.blanks > 0 ? (
                <StatusBadge tone="warning">{t('classrooms.phone.marksMissing', { count: r.blanks, value: formatNumber(r.blanks) })}</StatusBadge>
              ) : undefined
            }
            {...open(r.studentId)}
          />
        )
      }}
    />
  )
}
