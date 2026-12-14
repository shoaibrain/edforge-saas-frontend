/**
 * The student list on a phone (/students, #717 spec §5.3). One server-paged
 * query (25 at a time, with the search and the class the person picked),
 * rows grouped by grade, "Show 25 more", and a tap through to the student.
 *
 * Upright it is the one data view (#756 §6.5): the root title, the toolbar
 * pinned under the compact bar, the filter sheet with a live count, chips,
 * and "No students match these filters". The filters (Class, Status) run on
 * the server, so the sheet counts a draft with one debounced total request.
 *
 * The desktop list drains every page and adds rates, rosters, families and
 * the duplicate scan for its checks band, export and bulk actions. A phone
 * budget rules that out (P6), so those stay on larger screens.
 *
 * Upright, a teacher (anyone who does not lead the school) sees their own
 * classes instead (board A6, `TeacherStudents`); one who teaches no class
 * sees this list.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import {
  Button,
  CursorPager,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListRow,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  RowInitials,
  decodeFilters,
  encodeFilters,
  sameFilters,
  useIsPhonePortrait,
  useListFilters,
  cardSlots,
  type FilterValue,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { House, Plus, UserPlus } from 'lucide-react'
import { useAcadFlag, useIsSchoolLead, useResourcePermissions } from '@edforge/abac'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useStudentTotal, useStudents } from '../../../hooks/useStudents'
import { useCanListFamilies, useFamilies } from '../../../hooks/useFamily'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useSchoolProfile } from '../../../hooks/useSchool'
import { examGradeChoices } from '../../../lib/exams/grades'
import { useDebounce } from '../../../hooks/useDebounce'
import { useAcademicsI18n, usePhoneDigits, usePhoneNumber } from '../../../lib/i18n'
import { legacyStudentStatus, studentGroups, studentServerFilters } from '../../../lib/phone-list-filters'
import { studentName, studentsListSpec } from './studentsListSpec'
import type { StudentsModuleSearch } from '../../../lib/school/students-search'
import { gradeName } from '../curriculum/labels'
import { FAMILY_LIST } from './phone/PhoneFamilies'
import { TeacherStudents } from './phone/TeacherStudents'

const PAGE = 25

export function PhoneStudents() {
  const portrait = useIsPhonePortrait()
  const lead = useIsSchoolLead(useActiveSchoolId() || null)
  return portrait && !lead ? <TeacherStudents fallback={<SchoolStudents />} /> : <SchoolStudents />
}

/** The school's students, server-paged. */
function SchoolStudents() {
  const { t } = useAcademicsI18n()
  // Upright, counts in the UI language's digits (P9); on its side as before.
  const formatNumber = usePhoneNumber()
  const digits = usePhoneDigits()
  const navigate = useNavigate()
  const router = useRouter()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const portrait = useIsPhonePortrait()
  const term = search.q ?? ''
  const grades = useSchoolEnabledGradeOptions(schoolId || null)
  const profile = useSchoolProfile(schoolId || null)
  const gradeCodes = useMemo(() => {
    const enabled = examGradeChoices(profile.data?.enabledGradeLevels)
    return enabled.length > 0 ? enabled.map((c) => c.value) : grades.options.map((o) => o.value)
  }, [profile.data?.enabledGradeLevels, grades.options])
  const perms = useResourcePermissions('students')
  const familiesOn = useCanListFamilies(schoolId)
  const families = useFamilies(schoolId, FAMILY_LIST)
  const waiting = useStudentTotal(schoolId, { status: 'pending' })

  const setSearch = (patch: Partial<StudentsModuleSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  // The school's active students by default; Status asks for suspended or every student. An old `?status=` link lands on it.
  const legacyStatus = legacyStudentStatus(search.status)
  const value = useMemo(() => {
    const decoded = decodeFilters(search.filters)
    return legacyStatus && decoded.status === undefined ? { ...decoded, status: legacyStatus } : decoded
  }, [search.filters, legacyStatus])
  const phoneReads = useAcadFlag('acadPhoneReads')
  const groups = useMemo(() => studentGroups(t, gradeCodes, (code) => digits(gradeName(code, t)), phoneReads), [t, gradeCodes, digits, phoneReads])
  const filters = useListFilters(groups, value, (next) => setSearch({ filters: encodeFilters(next), status: undefined }))
  const serverFilters = (v: Readonly<FilterValue>) => ({ ...(term.length >= 2 ? { searchTerm: term } : {}), ...studentServerFilters(v, phoneReads) })

  // A class in the link is only offered once the grades are known: until then the list waits, rather than reading every student first.
  const held = value.class !== undefined && (profile.isLoading || grades.isLoading)
  const list = useStudents({ schoolId, filters: serverFilters(filters.value), sort: 'grade', limit: PAGE, enabled: !held })
  const students = useMemo(() => (list.data?.pages ?? []).flatMap((p) => p.items), [list.data])
  const total = list.data?.pages[0]?.total

  // The sheet's live count: the applied value reuses the list's total; a draft asks once per pause, once the pause has caught up with it.
  const [draft, setDraft] = useState<FilterValue>({})
  const settled = useDebounce(draft, 300)
  const draftTotal = useStudentTotal(schoolId, serverFilters(settled), { enabled: filters.open && sameFilters(settled, draft) && !sameFilters(settled, filters.value) })
  const openSheet = () => {
    setDraft(filters.value)
    filters.openSheet()
  }
  const resultCount = (d: Readonly<FilterValue>) =>
    sameFilters(d, filters.value) ? total ?? undefined : sameFilters(d, settled) && !draftTotal.isFetching ? draftTotal.data ?? undefined : undefined

  const byGrade = useMemo(() => {
    const out: Array<{ grade: string; rows: typeof students }> = []
    for (const s of students) {
      const g = s.currentGradeLevel ?? ''
      const last = out[out.length - 1]
      if (last && last.grade === g) last.rows.push(s)
      else out.push({ grade: g, rows: [s] })
    }
    return out
  }, [students])

  const open = (id: string) => {
    const to = { to: '/students/$studentId', params: { studentId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const toTab = (tab: 'families' | 'enrollments') => {
    const to = { to: '/students', search: { tab } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const familyCount = families.data ? `${formatNumber(families.data.items.length)}${families.data.hasMore ? '+' : ''}` : undefined
  const gradeLabel = useCallback((code: string) => (code ? digits(gradeName(code, t)) : t('studentsModule.phone.noGrade')), [digits, t])
  // The list board's one spec (S8-02): the card's title and meta are the table's Student cell.
  const spec = useMemo(() => studentsListSpec({ t, gradeLabel, rowHref: (s) => `/students/${s.studentId}` }), [t, gradeLabel])

  const state = list.isLoading || held ? 'loading' : list.isError && students.length === 0 ? 'error' : students.length === 0 ? 'empty' : 'ready'
  const narrowed = filters.on || term.length >= 2
  const listName = t('phoneLists.students.list')
  // Upright, the line says what the server counted: active students by default, not the Academics tile's
  // "enrolled this year" (#777 QA 6a). On its side it keeps "N students".
  const listedStatus = studentServerFilters(filters.value, phoneReads).status
  const totalKey = !portrait ? 'studentsModule.phone.total' : listedStatus === 'active' ? 'studentsModule.phone.totalActive' : listedStatus === 'suspended' ? 'studentsModule.phone.totalSuspended' : 'studentsModule.phone.total'

  return (
    <MobilePageFrame
      title={t('studentsModule.phone.title')}
      chrome={portrait ? 'root' : undefined}
      titleDisplay="hidden"
      trailing={
        perms.create ? (
          <Button variant="ghost" size="icon" aria-label={t('school.students.addStudent')} onClick={() => void navigate({ to: '/students/new', search: {} as never })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={
        <ListToolbar
          listName={listName}
          search={term}
          onSearch={(q) => setSearch({ q: q || undefined })}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={openSheet}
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
        <p className="m-0 -mb-3 px-4 text-sm text-[rgb(var(--text-secondary))]">{t(totalKey, { count: total, value: formatNumber(total) })}</p>
      )}
      {state === 'empty' && narrowed ? (
        <ListFilterEmpty listName={listName} onClear={() => setSearch({ q: undefined, filters: undefined, status: undefined })} />
      ) : state !== 'ready' ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={state}
          empty={{ title: t('studentsModule.phone.emptyTitle') }}
          onRetry={() => void list.refetch()}
        />
      ) : (
        byGrade.map((g, i) => (
          <GroupedList key={`${g.grade}-${i}`} header={gradeLabel(g.grade)}>
            {g.rows.map((s) => {
              const slots = cardSlots(spec.fields, s)
              return <MobileCardRow key={s.studentId} leading={<RowInitials name={studentName(s)} src={personPicture('student', s.studentId)} />} title={slots.title} meta={slots.meta} {...open(s.studentId)} />
            })}
          </GroupedList>
        ))
      )}
      {state === 'ready' && (
        <CursorPager
          variant="more"
          size={PAGE}
          hasPrev={false}
          hasNext={!!list.hasNextPage}
          onPrev={() => undefined}
          onNext={() => void list.fetchNextPage()}
          loading={list.isFetchingNextPage}
          shown={students.length}
          total={total ?? undefined}
        />
      )}

      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        onDraftChange={setDraft}
        resultCount={resultCount}
      />
    </MobilePageFrame>
  )
}
