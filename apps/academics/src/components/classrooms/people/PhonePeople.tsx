/**
 * The classroom roster on a phone (?tab=people, no step): one row per
 * student with initials, the student number and today's attendance when it
 * is not "present", tapping through to the student. Adding students, roll
 * numbers and the roster PDF are the existing steps, reached from the rows
 * below the list.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { FileDown, ListOrdered, UserPlus } from 'lucide-react'
import { Avatar, GroupedList, ListRow, MobileCardList, MobileCardRow, SearchBar, StatusBadge } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { PeopleRow, TodayStatus } from '../../../lib/people-insights'

const SEARCH_FROM = 25
const TODAY_TONE: Partial<Record<TodayStatus, 'danger' | 'warning' | 'info'>> = { absent: 'danger', late: 'warning', partial: 'warning', excused: 'info' }

export interface PhonePeopleProps {
  rows: readonly PeopleRow[]
  loading: boolean
  canAdd: boolean
  canNumber: boolean
  onStep: (mode: 'add' | 'roster' | 'rolls') => void
}

export function PhonePeople({ rows, loading, canAdd, canNumber, onStep }: PhonePeopleProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = useMemo(
    () => [...rows].filter((r) => !q || r.name.toLowerCase().includes(q) || r.number.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name)),
    [rows, q],
  )
  const open = (id: string) => {
    const to = { to: '/students/$studentId', params: { studentId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }

  return (
    <>
      {rows.length > SEARCH_FROM && <SearchBar value={query} onChange={setQuery} placeholder={t('classrooms.phone.search')} debounceMs={0} minChars={1} />}
      <MobileCardList
        items={shown}
        getKey={(r) => r.studentId}
        state={loading ? 'loading' : rows.length === 0 || shown.length === 0 ? 'empty' : 'ready'}
        empty={{ title: rows.length === 0 ? t('classrooms.progress.noStudents') : t('classrooms.people.noMatch') }}
        header={rows.length > 0 ? t('classrooms.phone.studentsCount', { count: rows.length, value: formatNumber(rows.length) }) : undefined}
        renderRow={(r) => (
          <MobileCardRow
            leading={<Avatar decorative name={r.name} src={personPicture('student', r.studentId)} size="md" className="ring-0" />}
            title={r.name}
            meta={r.number ? t('classrooms.phone.number', { number: r.number }) : undefined}
            trailing={TODAY_TONE[r.today] ? <StatusBadge tone={TODAY_TONE[r.today]}>{t(`attendance.status.${r.today === 'partial' ? 'half_day' : r.today}.label`)}</StatusBadge> : undefined}
            {...open(r.studentId)}
          />
        )}
      />
      {(canAdd || canNumber || rows.length > 0) && (
        <GroupedList aria-label={t('classrooms.phone.rosterActions')}>
          {canAdd && <ListRow icon={UserPlus} title={t('classrooms.people.addStudents')} onPress={() => onStep('add')} />}
          {canNumber && <ListRow icon={ListOrdered} title={t('classrooms.people.rollNumbers')} onPress={() => onStep('rolls')} />}
          {rows.length > 0 && <ListRow icon={FileDown} title={t('classrooms.people.rosterPdf')} onPress={() => onStep('roster')} />}
        </GroupedList>
      )}
    </>
  )
}
