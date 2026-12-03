/**
 * The student list on a phone (/students, #717 spec §5.3). One server-paged
 * query (25 at a time, with the search, grade and status the person picked),
 * rows grouped by grade, "Show 25 more", and a tap through to the student.
 *
 * The desktop list drains every page and adds rates, rosters, families and
 * the duplicate scan for its checks band, export and bulk actions. A phone
 * budget rules that out (P6), so those stay on larger screens.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import {
  Avatar,
  Button,
  FilterSheet,
  GroupedList,
  ListRow,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  SearchBar,
  StatusBadge,
  type FilterValue,
} from '@edforge/ui'
import { House, Plus, UserPlus } from 'lucide-react'
import { useResourcePermissions } from '@edforge/abac'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useStudentTotal, useStudents } from '../../../hooks/useStudents'
import { useCanListFamilies, useFamilies } from '../../../hooks/useFamily'
import { useSchoolEnabledGradeOptions } from '../../../hooks/useGradeOptions'
import { useSchoolProfile } from '../../../hooks/useSchool'
import { examGradeChoices } from '../../../lib/exams/grades'
import { useDebounce } from '../../../hooks/useDebounce'
import { useAcademicsI18n } from '../../../lib/i18n'
import { fullName, statusGroup, type StatusGroup } from '../../../lib/school/students'
import type { StudentsModuleSearch } from '../../../lib/school/students-search'
import { gradeName } from '../curriculum/labels'
import { FAMILY_LIST } from './phone/PhoneFamilies'

const PAGE = 25
type PhoneStatus = 'active' | 'pending' | 'suspended' | 'all'
const STATUSES: PhoneStatus[] = ['active', 'pending', 'suspended', 'all']
const STATUS_TONE: Partial<Record<StatusGroup, 'warning' | 'danger' | 'neutral'>> = { pending: 'warning', suspended: 'danger', left: 'neutral' }

export function PhoneStudents() {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const router = useRouter()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const [query, setQuery] = useState(search.q ?? '')
  const term = useDebounce(query.trim(), 300)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const status: PhoneStatus = (STATUSES as string[]).includes(search.status ?? '') ? (search.status as PhoneStatus) : 'active'
  const grade = search.grade ?? null
  const grades = useSchoolEnabledGradeOptions(schoolId || null)
  const profile = useSchoolProfile(schoolId || null)
  const enabledCodes = examGradeChoices(profile.data?.enabledGradeLevels)
  const gradeCodes = enabledCodes.length > 0 ? enabledCodes.map((c) => c.value) : grades.options.map((o) => o.value)
  const perms = useResourcePermissions('students')
  const familiesOn = useCanListFamilies(schoolId)
  const families = useFamilies(schoolId, FAMILY_LIST)
  const waiting = useStudentTotal(schoolId, { status: 'pending' })

  const list = useStudents({
    schoolId,
    filters: {
      ...(term.length >= 2 ? { searchTerm: term } : {}),
      ...(grade ? { gradeLevel: grade } : {}),
      ...(status !== 'all' ? { status } : {}),
    },
    sort: 'grade',
    limit: PAGE,
  })
  const students = useMemo(() => (list.data?.pages ?? []).flatMap((p) => p.items), [list.data])
  const total = list.data?.pages[0]?.total

  const groups = useMemo(() => {
    const out: Array<{ grade: string; rows: typeof students }> = []
    for (const s of students) {
      const g = s.currentGradeLevel ?? ''
      const last = out[out.length - 1]
      if (last && last.grade === g) last.rows.push(s)
      else out.push({ grade: g, rows: [s] })
    }
    return out
  }, [students])

  const setSearch = (patch: Partial<StudentsModuleSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  const filterCount = (grade ? 1 : 0) + (status !== 'active' ? 1 : 0)
  const open = (id: string) => {
    const to = { to: '/students/$studentId', params: { studentId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const toTab = (tab: 'families' | 'enrollments') => {
    const to = { to: '/students', search: { tab } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const familyCount = families.data ? `${formatNumber(families.data.items.length)}${families.data.hasMore ? '+' : ''}` : undefined
  const gradeLabel = (code: string) => (code ? gradeName(code, t) : t('studentsModule.phone.noGrade'))

  const state = list.isLoading ? 'loading' : list.isError && students.length === 0 ? 'error' : students.length === 0 ? 'empty' : 'ready'

  return (
    <MobilePageFrame
      title={t('studentsModule.phone.title')}
      titleDisplay="hidden"
      trailing={
        perms.create ? (
          <Button variant="ghost" size="icon" aria-label={t('school.students.addStudent')} onClick={() => void navigate({ to: '/students/new', search: {} as never })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder={t('studentsModule.phone.search')}
          filterCount={filterCount}
          onOpenFilters={() => setFiltersOpen(true)}
        />
      }
    >
      <GroupedList header={t('studentsModule.phone.records.header')}>
        {familiesOn && !families.isError && <ListRow icon={House} title={t('studentsModule.phone.records.families')} value={familyCount} {...toTab('families')} />}
        <ListRow
          icon={UserPlus}
          title={t('studentsModule.phone.records.enrollments')}
          value={waiting.data ? <span className="text-[rgb(var(--state-warning-fg))]">{t('studentsModule.phone.records.waiting', { count: waiting.data, value: formatNumber(waiting.data) })}</span> : undefined}
          {...toTab('enrollments')}
        />
      </GroupedList>
      {total != null && state === 'ready' && (
        <p className="m-0 -mb-3 px-4 text-sm text-[rgb(var(--text-secondary))]">{t('studentsModule.phone.total', { count: total, value: formatNumber(total) })}</p>
      )}
      {state !== 'ready' ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={state}
          empty={{ title: t('studentsModule.phone.emptyTitle'), body: filterCount > 0 || term ? t('studentsModule.phone.emptyFiltered') : undefined }}
          onRetry={() => void list.refetch()}
        />
      ) : (
        groups.map((g, i) => (
          <GroupedList key={`${g.grade}-${i}`} header={gradeLabel(g.grade)}>
            {g.rows.map((s) => {
              const group = statusGroup(s.status)
              const tone = STATUS_TONE[group]
              const name = fullName(s)
              return (
                <MobileCardRow
                  key={s.studentId}
                  leading={<Avatar name={name} size="md" className="ring-0" />}
                  title={name}
                  meta={[gradeLabel(s.currentGradeLevel ?? ''), s.studentNumber ? t('studentsModule.phone.number', { number: s.studentNumber }) : ''].filter(Boolean).join(' · ')}
                  trailing={tone ? <StatusBadge tone={tone}>{t(`school.students.status.${group}`)}</StatusBadge> : undefined}
                  {...open(s.studentId)}
                />
              )
            })}
          </GroupedList>
        ))
      )}
      {state === 'ready' && list.hasNextPage && (
        <button
          type="button"
          onClick={() => void list.fetchNextPage()}
          disabled={list.isFetchingNextPage}
          className="min-h-12 rounded-xl border-0 bg-[rgb(var(--background-secondary))] px-4 text-base font-semibold text-[rgb(var(--tint))] disabled:opacity-60"
        >
          {list.isFetchingNextPage ? t('studentsModule.phone.loading') : t('studentsModule.phone.more', { count: PAGE })}
        </button>
      )}

      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        value={{ status, grade: grade ?? '' }}
        resetValue={{ status: 'active', grade: '' }}
        sections={[
          { id: 'status', label: t('studentsModule.phone.statusFilter'), type: 'single', options: STATUSES.map((s) => ({ value: s, label: t(`studentsModule.phone.status.${s}`) })) },
          {
            id: 'grade',
            label: t('studentsModule.phone.gradeFilter'),
            type: 'single',
            options: [{ value: '', label: t('studentsModule.phone.allGrades') }, ...gradeCodes.map((code) => ({ value: code, label: gradeName(code, t) }))],
          },
        ]}
        onApply={(v: FilterValue) => {
          const nextStatus = String(v.status ?? 'active') as PhoneStatus
          const nextGrade = String(v.grade ?? '')
          setSearch({ status: nextStatus === 'active' ? undefined : (nextStatus as StudentsModuleSearch['status']), grade: nextGrade || undefined })
          setFiltersOpen(false)
        }}
      />
    </MobilePageFrame>
  )
}
