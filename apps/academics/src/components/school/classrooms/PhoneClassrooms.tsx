/**
 * Classrooms on a phone (/classrooms, #717 spec §5.3, #756 §6.2), tapping
 * through to the classroom. No per-classroom reads (P6): today's counts come
 * from the one attendance overview read the attendance board uses
 * (`usePhoneClasses`). The tiles, the list grid and the quick look stay on
 * larger screens.
 *
 * Upright, by persona (§2 principle 6):
 * - Admin and principal (board A2): grade sections, not subject classrooms
 *   (C-2), "Not marked yet" first, then "Marked today · N classrooms"; each row
 *   with its class teacher, its students and "Not taken" or "N present"
 *   ("Taken" when the overview does not count who attended).
 * - Teacher (board A5): their own classes. "Today" in timetable order, each
 *   with what it still needs, then "Rest of the week" with its days.
 *
 * On its side the phone keeps the classroom list: the teacher's own
 * classrooms first, then by grade.
 *
 * Every view is the one data view (#756 §6.5): search and filters run on the
 * loaded rows, so the sheet's count is the rows it then shows. A lead
 * filters by Attendance and Grade, a teacher by When and Needs.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { UserRoundCog } from 'lucide-react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { useIsSchoolLead, useResourcePermissions } from '@edforge/abac'
import { periodClockLabel } from '@edforge/date-utils'
import {
  Button,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListRow,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  StatusBadge,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
  type FilterGroup,
  type FilterValue,
} from '@edforge/ui'
import { useAcademicsI18n, usePhoneDigits, usePhoneNumber } from '../../../lib/i18n'
import { sortGradeCodes } from '../../../schemas/course.form'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { classLeadGroups, classTeacherGroups, type ClassRowLike } from '../../../lib/phone-list-filters'
import { classesByDay, type GradeSection } from '../../../lib/grade-sections'
import { classPill, classesLater, classesToday, clockMinutes, sectionPill } from '../../../lib/teacher-classes'
import type { ClassroomsModuleSearch } from '../../../lib/school/classrooms-search'
import { gradeName } from '../curriculum/labels'
import { className, sectionName } from './class-names'
import { usePhoneClasses, type PhoneClassRow } from './usePhoneClasses'
import { PhoneReplaceTeacher } from './ReplaceTeacherDialog'

type MineRow = PhoneClassRow & { letter: string }

/** "Sun, Tue" in the person's language. */
function dayNames(days: readonly number[], language: string): string {
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' })
  } catch {
    format = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' })
  }
  // 1 January 2023 was a Sunday.
  return days.map((d) => format.format(new Date(Date.UTC(2023, 0, 1 + d)))).join(', ')
}

export function PhoneClassrooms() {
  const { t, i18n } = useAcademicsI18n()
  // Upright, counts in the UI language's digits (P9); on its side as before.
  const n = usePhoneNumber()
  const digits = usePhoneDigits()
  const navigate = useNavigate()
  const router = useRouter()
  const search = useSearch({ strict: false }) as ClassroomsModuleSearch
  const portrait = useIsPhonePortrait()
  const data = usePhoneClasses()
  const lead = useIsSchoolLead(data.schoolId)
  const canSchedule = !!useResourcePermissions('scheduling', data.schoolId || undefined).edit
  const [replacing, setReplacing] = useState(false)
  const view: 'sections' | 'mine' | 'list' = !portrait ? 'list' : lead ? 'sections' : 'mine'
  const periods = useSchoolClassPeriods(data.schoolId, view === 'mine')
  const query = search.q ?? ''

  const sectionOf = useMemo(() => new Map(data.sections.flatMap((s) => s.classroomIds.map((id) => [id, s] as const))), [data.sections])
  // Named as its grade section is: a course over several grades puts each classroom in the grade its identifier names.
  const mine = useMemo<MineRow[]>(
    () => data.rows.filter((r) => r.mine).map((r) => ({ ...r, grade: sectionOf.get(r.id)?.grade ?? r.grade, letter: sectionOf.get(r.id)?.letter ?? '' })),
    [data.rows, sectionOf],
  )
  // On its side too, what is due is what Today counts (`due`).
  const listRows = data.rows
  const items: ReadonlyArray<ClassRowLike> = view === 'sections' ? data.sections : view === 'mine' ? mine : listRows
  const gradesHere = useMemo(() => sortGradeCodes([...new Set(items.map((r) => r.grade).filter(Boolean))]), [items])
  const groupsDef = useMemo<FilterGroup<ClassRowLike>[]>(
    () => (lead && view !== 'mine' ? classLeadGroups(t, items, gradesHere, (g) => digits(gradeName(g, t))) : classTeacherGroups(t, items, view === 'mine')),
    [lead, view, t, items, gradesHere, digits],
  )
  const set = (patch: Partial<ClassroomsModuleSearch>) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  const value = useMemo(() => decodeFilters(search.filters), [search.filters])
  const filters = useListFilters(groupsDef, value, (next) => set({ filters: encodeFilters(next) }))
  const q = query.trim().toLowerCase()
  const hit = (...texts: Array<string | null | undefined>) => !q || texts.some((x) => !!x && x.toLowerCase().includes(q))

  const open = (id: string) => {
    const to = { to: '/classrooms/$sectionId', params: { sectionId: id } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const listName = t('phoneLists.classes.list')
  const studentsLine = (count: number) => t('classrooms.phone.studentsCount', { count, value: n(count) })
  const notTakenPill = { tone: 'warning', label: t('phoneLists.classes.notTaken') } as const
  const takenPill = { tone: 'success', label: t('phoneLists.classes.taken') } as const
  // "33 present" once the overview counts who attended (board A2); "Taken" from an older server.
  const markedPill = (present: number | undefined) => (present !== undefined ? ({ tone: 'success', label: t('phoneLists.classes.present', { value: n(present) }) } as const) : takenPill)

  let body: ReactNode = null
  let countDraft: (draft: Readonly<FilterValue>) => number

  if (view === 'sections') {
    const searched = data.sections.filter((s) => hit(sectionName(s, t, n), ...s.teachers))
    const shown = filters.filter(searched)
    countDraft = (draft) => filters.filter(searched, draft).length
    const day = classesByDay(shown)
    const row = (s: GradeSection) => (
      <ListRow
        key={s.key}
        title={sectionName(s, t, n)}
        subtitle={[s.classTeacher ? t('phoneLists.classes.classTeacher', { name: s.classTeacher }) : '', studentsLine(s.students)].filter(Boolean).join(' · ')}
        status={s.today === 'notTaken' ? notTakenPill : s.today === 'taken' ? markedPill(s.present) : undefined}
        accessory="none"
        {...open(s.openId)}
      />
    )
    if (shown.length > 0) {
      body =
        data.dayKnown && data.schoolDay ? (
          <>
            {/* "10 classrooms · 4 marked today · 6 not yet" (P-4 board): the rows below, counted. */}
            <p className="px-4 pb-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]" data-testid="classes-day-summary">
              {t('classrooms.phone.daySummary', { count: shown.length, total: n(shown.length), marked: n(day.marked.length), notYet: n(day.notMarked.length) })}
            </p>
            {day.notMarked.length > 0 && <GroupedList header={t('phoneLists.classes.notMarkedYet')}>{day.notMarked.map(row)}</GroupedList>}
            {day.marked.length > 0 && <GroupedList header={t('phoneLists.classes.markedToday', { count: day.marked.length, value: n(day.marked.length) })}>{day.marked.map(row)}</GroupedList>}
            {day.other.length > 0 && <GroupedList header={t('phoneLists.classes.notToday')}>{day.other.map(row)}</GroupedList>}
          </>
        ) : data.dayKnown ? (
          // The school is closed today: no class meets, so none is "not marked".
          <GroupedList header={t('phoneLists.classes.notToday')}>{shown.map(row)}</GroupedList>
        ) : (
          <GroupedList aria-label={t('phoneLists.classes.all')}>{shown.map(row)}</GroupedList>
        )
    }
  } else if (view === 'mine') {
    const searched = mine.filter((r) => hit(className(r, t, n), r.title, r.teacher))
    const shown = filters.filter(searched)
    countDraft = (draft) => filters.filter(searched, draft).length
    const now = clockMinutes(data.timeZone)
    const today = classesToday(shown, periods.data?.items ?? [], data.weekday)
    const later = classesLater(shown)
    const isClassTeacher = (r: MineRow) => !!data.staffId && sectionOf.get(r.id)?.classTeacherId === data.staffId
    const classTeacher = (r: MineRow) => (isClassTeacher(r) ? t('phoneLists.classes.youClassTeacher') : '')
    const room = (r: MineRow) => (r.room ? t('phoneLists.classes.room', { room: r.room }) : '')
    if (shown.length > 0) {
      body = (
        <>
          {today.length > 0 && (
            <GroupedList header={t('phoneLists.classes.today')}>
              {today.map(({ row: r, start }) => {
                // Its own classroom first; else its grade section's day only when own count is unknown.
                const pill = r.recorded === null ? sectionPill(classPill(r, start, now), sectionOf.get(r.id), isClassTeacher(r), start, now, data.mode) : null
                const status =
                  r.recorded !== null
                    ? r.recorded === 0 && r.due
                      ? notTakenPill
                      : r.recorded > 0 && r.recorded < r.students
                        ? ({ tone: 'warning', label: t('classrooms.phone.ofMarked', { recorded: n(r.recorded), total: n(r.students) }) } as const)
                        : r.recorded > 0
                          ? takenPill
                          : undefined
                    : pill === 'taken'
                      ? takenPill
                      : pill === 'notTaken'
                        ? notTakenPill
                        : undefined
                return (
                  <ListRow
                    key={r.id}
                    title={className(r, t, n)}
                    subtitle={[start ? digits(periodClockLabel(start, i18n.language)) : '', room(r), classTeacher(r)].filter(Boolean).join(' · ') || undefined}
                    status={status}
                    accessory="none"
                    {...open(r.id)}
                  />
                )
              })}
            </GroupedList>
          )}
          {later.length > 0 && (
            <GroupedList header={t('phoneLists.classes.restOfWeek')}>
              {later.map((r) => (
                <ListRow
                  key={r.id}
                  title={className(r, t, n)}
                  subtitle={[dayNames(r.days, i18n.language), room(r), classTeacher(r)].filter(Boolean).join(' · ') || undefined}
                  accessory="none"
                  {...open(r.id)}
                />
              ))}
            </GroupedList>
          )}
        </>
      )
    }
  } else {
    const searched = listRows.filter((r) => hit(r.title, r.teacher))
    const shown = filters.filter(searched)
    countDraft = (draft) => filters.filter(searched, draft).length
    const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, undefined, { numeric: true })
    const groups: Array<{ key: string; label: string; rows: typeof shown }> = []
    const own = shown.filter((r) => r.mine).sort(byTitle)
    if (own.length > 0) groups.push({ key: 'mine', label: t('classrooms.phone.yours'), rows: own })
    const by = new Map<string, typeof shown>()
    for (const r of shown.filter((x) => !x.mine)) by.set(r.grade, [...(by.get(r.grade) ?? []), r])
    const order = sortGradeCodes([...by.keys()].filter(Boolean))
    if (by.has('')) order.push('')
    for (const g of order) groups.push({ key: g || 'none', label: g ? digits(gradeName(g, t)) : t('classrooms.phone.noGrade'), rows: (by.get(g) ?? []).sort(byTitle) })
    if (shown.length > 0) {
      body = groups.map((g) => (
        <GroupedList key={g.key} header={g.label}>
          {g.rows.map((r) => (
            <MobileCardRow
              key={r.id}
              title={r.title}
              meta={[r.teacher, studentsLine(r.students)].filter(Boolean).join(' · ')}
              trailing={
                // A classroom not due today owes no register, so it is not "Not taken".
                r.recorded === null || (r.recorded === 0 && !r.due) ? undefined : r.recorded > 0 ? (
                  <StatusBadge tone={r.recorded >= r.students ? 'success' : 'warning'}>{t('classrooms.phone.ofMarked', { recorded: n(r.recorded), total: n(r.students) })}</StatusBadge>
                ) : (
                  <StatusBadge tone="warning">{t('classrooms.phone.notTakenShort')}</StatusBadge>
                )
              }
              {...open(r.id)}
            />
          ))}
        </GroupedList>
      ))
    }
  }

  const loading = data.loading || (view === 'mine' && data.staffLoading)

  return (
    <MobilePageFrame
      // "Classrooms" upright and on its side, as the dock names it (P-4: one name for every role, S7-10).
      title={t('classrooms.phone.listTitle')}
      chrome={portrait ? 'root' : undefined}
      titleDisplay="hidden"
      accessory={
        <ListToolbar
          listName={listName}
          search={query}
          onSearch={(next) => set({ q: next || undefined })}
          debounceMs={0}
          minChars={1}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
    >
      {canSchedule && data.schoolId && !data.error && !loading && (
        <div className="px-4 pb-2 pt-1">
          <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => setReplacing(true)}>
            <UserRoundCog className="mr-2 h-4 w-4" aria-hidden />
            {t('school.classrooms.replace.action')}
          </Button>
        </div>
      )}
      {data.error && !loading ? (
        // A read failed: say so and offer it again, never "No classes".
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state="error"
          onRetry={data.retry}
          empty={{ title: t('school.gradebook.noClassrooms') }}
        />
      ) : !loading && items.length > 0 && body === null ? (
        <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined })} />
      ) : loading || body === null ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={loading ? 'loading' : 'empty'}
          empty={{ title: view === 'mine' ? t('phoneLists.classes.noneYours') : t('school.gradebook.noClassrooms') }}
        />
      ) : (
        body
      )}
      <FilterSheet open={filters.open} onClose={filters.closeSheet} sections={filters.sections} value={filters.value} onApply={filters.apply} resultCount={countDraft} />
      {replacing && <PhoneReplaceTeacher schoolId={data.schoolId} yearId={data.yearId} onClose={() => setReplacing(false)} />}
    </MobilePageFrame>
  )
}
