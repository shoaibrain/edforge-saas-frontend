/**
 * A teacher's Students on an upright phone (#756 §6.2, P5, board A6): a
 * section per class they teach, their class-teacher section first ("Class 7 B
 * · you are the class teacher", then "Class 8 A · Maths"); each student with
 * initials, name and roll, and "Absent today" once the class's marks say so.
 * The toolbar searches names and rolls; the sheet filters by Class and Status.
 *
 * Someone who teaches no class this year sees the school's list instead
 * (`fallback`), as a counselor or nurse with access to it does.
 */
import { useMemo, type ReactNode } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { Avatar, FilterSheet, GroupedList, ListFilterEmpty, ListRow, ListToolbar, MobileCardList, MobileCardRow, MobilePageFrame, decodeFilters, encodeFilters, useListFilters } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useAcademicsI18n, usePhoneNumber } from '../../../../lib/i18n'
import { teacherStudentGroups, type TaughtStudentLike } from '../../../../lib/phone-list-filters'
import type { StudentsModuleSearch } from '../../../../lib/school/students-search'
import { className } from '../../classrooms/class-names'
import { usePhoneClasses } from '../../classrooms/usePhoneClasses'
import { useTeacherStudents, type TaughtSection } from './useTeacherStudents'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** "Class 7 B · you are the class teacher", or the class and its subject: "Class 8 A · Maths". */
function heading(s: TaughtSection, t: Translate, n: (v: number) => string): string {
  const name = { grade: s.row.grade, letter: s.letter, title: s.row.title }
  return s.classTeacher ? t('phoneLists.students.youClassTeacher', { name: className(name, t, n) }) : className({ ...name, subject: s.row.subject }, t, n)
}

export function TeacherStudents({ fallback }: { fallback: ReactNode }) {
  const { t } = useAcademicsI18n()
  const formatNumber = usePhoneNumber()
  const navigate = useNavigate()
  const router = useRouter()
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const data = usePhoneClasses()
  const mine = useTeacherStudents(data)

  const headings = useMemo(() => new Map(mine.sections.map((s) => [s.id, heading(s, t, formatNumber)])), [mine.sections, t, formatNumber])
  const classes = useMemo(() => mine.sections.map((s) => ({ id: s.id, label: headings.get(s.id) ?? '' })), [mine.sections, headings])
  const groups = useMemo(() => teacherStudentGroups(t, classes, mine.marksToday), [t, classes, mine.marksToday])
  const set = (patch: Partial<StudentsModuleSearch>) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  // A link from the school's list (a grade, Suspended) narrows nothing here: the filters keep only what the sheet offers.
  const value = useMemo(() => decodeFilters(search.filters), [search.filters])
  const filters = useListFilters<TaughtStudentLike>(groups, value, (next) => set({ filters: encodeFilters(next), status: undefined }))

  const term = (search.q ?? '').trim().toLowerCase()
  const hit = (s: { name: string; roll: string | null }) => !term || s.name.toLowerCase().includes(term) || (s.roll ?? '').toLowerCase() === term
  const searched = mine.sections.flatMap((s) => s.students.filter(hit))
  const shown = new Set(filters.filter(searched).map((s) => s.key))
  const sections = mine.sections.map((s) => ({ ...s, students: s.students.filter((x) => shown.has(x.key)) })).filter((s) => s.students.length > 0)

  if (mine.none) return <>{fallback}</>

  const open = (studentId: string) => {
    const to = { to: '/students/$studentId', params: { studentId } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const listName = t('phoneLists.students.list')
  const narrowed = filters.on || term.length > 0
  const state = mine.loading ? 'loading' : mine.error ? 'error' : sections.length === 0 ? 'empty' : 'ready'

  return (
    <MobilePageFrame
      title={t('studentsModule.phone.title')}
      chrome="root"
      titleDisplay="hidden"
      accessory={
        <ListToolbar
          listName={listName}
          search={search.q ?? ''}
          onSearch={(q) => set({ q: q || undefined })}
          debounceMs={0}
          minChars={1}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
    >
      {state === 'empty' && narrowed ? (
        <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined, status: undefined })} />
      ) : state !== 'ready' ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={state}
          empty={{ title: t('phoneLists.students.noneYours') }}
          onRetry={mine.retry}
        />
      ) : (
        sections.map((s) => (
          <GroupedList key={s.id} header={headings.get(s.id)}>
            {s.students.map((x) => (
              <ListRow
                key={x.key}
                leading={<Avatar decorative name={x.name} src={personPicture('student', x.studentId)} size="md" className="ring-0" />}
                title={x.name}
                subtitle={x.roll ? t('phoneLists.students.roll', { value: x.roll }) : undefined}
                status={x.absent ? { tone: 'danger', label: t('phoneLists.students.absentToday') } : undefined}
                accessory="none"
                {...open(x.studentId)}
              />
            ))}
          </GroupedList>
        ))
      )}
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(searched, draft).length}
      />
    </MobilePageFrame>
  )
}
