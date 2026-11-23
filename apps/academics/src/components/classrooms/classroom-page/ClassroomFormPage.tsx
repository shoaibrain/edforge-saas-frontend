/**
 * ClassroomFormPage — the full-page Add classroom and Edit classroom form
 * (/classrooms/create, /classrooms/:sectionId/edit).
 * A classroom is an Ed-Fi Section: one course, offered in a session, taught by
 * named staff, in a room, at set times. Four numbered steps and a summary rail
 * with live checks, on the guided-form primitives.
 *
 * Saving uses today's POST /academics/sections, which stores one class period,
 * one room, the teacher of record and co-teacher ids. Several meetings a week,
 * co-teacher roles, the learning environment and the teaching language wait on
 * the backend (CLASSROOM_PENDING); the page says so when they are used.
 *
 * On edit, course, year and term are fixed: attendance and marks already
 * belong to them. Teacher, room and timetable changes take a start date,
 * which waits on the backend too; until then they apply from today.
 */
import { useAcadFlag } from '@edforge/abac'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  FormProvider,
  SelectField,
  TextField,
  useFieldArray,
  useForm,
  zodResolver,
  type UseFormReturn,
} from '@edforge/forms'
import {
  Button,
  ChangeDiff,
  CheckList,
  DateInput,
  ErrorSummary,
  FormStep,
  GuidedFormLayout,
  InlineAlert,
  LockedValue,
  SummaryRail,
  WeekGrid,
  type ErrorSummaryItem,
  type FormStepState,
  type WeekBusyCell,
  type WeekGridPeriod,
} from '@edforge/ui'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { ArrowLeft, DoorOpen, Lightbulb, Lock, Plus, RotateCw, School, Sparkles, Trash2, User } from 'lucide-react'
import {
  CO_TEACHER_ROLES,
  EDUCATIONAL_ENVIRONMENTS,
  INSTRUCTION_LANGUAGES,
  classroomFormSchema,
  defaultClassroomFormData,
  type ClassroomFormData,
} from '../../../schemas/classroom.form'
import {
  busyCells,
  identifiersInUse,
  isVagueIdentifier,
  meetingsOf,
  singlePeriodEveryDay,
  suggestIdentifier,
  suggestMeetings,
  teacherLoad,
  TEACHER_LOAD_LIMIT,
} from '../../../lib/classroom-rules'
import { classroomBackendPending, evaluateClassroomChecks, toRuleDraft } from '../../../lib/classroom-checks'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAllSchoolSections, useCreateSection, useUpdateSection } from '../../../hooks/useSections'
import { useAcademicYears, useGradingPeriods } from '../../../hooks/useSchool'
import { flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../hooks/useStaff'
import { useSchoolClassPeriods, useSchoolLocations } from '../../../hooks/useScheduleResources'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import {
  parseApiError,
  type CreateSectionDto,
  type SectionResponseDto,
  type UpdateSectionDto,
} from '../../../services/academics.service'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'

/** i18n keys for the Ed-Fi environment values, which carry spaces and slashes. */
const ENVIRONMENT_KEY: Record<(typeof EDUCATIONAL_ENVIRONMENTS)[number], string> = {
  Classroom: 'classroom',
  Laboratory: 'laboratory',
  'Virtual/Online': 'online',
  'Independent study': 'independentStudy',
}

const STEP_FIELDS = {
  course: ['courseId', 'academicYearId', 'termId'],
  name: ['sectionNumber', 'sectionName', 'maxEnrollment', 'educationalEnvironment', 'instructionLanguage'],
  teachers: ['primaryTeacherId', 'coTeachers'],
  week: ['locationId', 'meetings'],
} as const

const REQUIRED_FIELDS: ReadonlyArray<keyof ClassroomFormData> = [
  'courseId',
  'academicYearId',
  'sectionNumber',
  'maxEnrollment',
  'primaryTeacherId',
]

/** The field a blocking check belongs to, for the error summary and the step states. */
const CHECK_FIELD: Record<string, string> = {
  course: 'courseId',
  year: 'academicYearId',
  identifier: 'sectionNumber',
  staff: 'coTeachers',
  teacherClash: 'meetings',
  roomClash: 'locationId',
  capacity: 'maxEnrollment',
}

/** Field errors as ErrorSummary items; nested co-teacher errors keep their field path as the id. */
function errorItems(errors: UseFormReturn<ClassroomFormData>['formState']['errors']): ErrorSummaryItem[] {
  const items: ErrorSummaryItem[] = []
  const walk = (node: unknown, path: string) => {
    if (!node || typeof node !== 'object') return
    const message = (node as { message?: unknown }).message
    if (typeof message === 'string' && message) {
      items.push({ fieldId: path, message })
      return
    }
    for (const [key, child] of Object.entries(node)) {
      if (key === 'ref' || key === 'type') continue
      walk(child, path ? `${path}.${key}` : key)
    }
  }
  walk(errors, '')
  return items
}

/** The school's calendar day (YYYY-MM-DD) in its own time zone; the device's day when unknown. */
function schoolToday(timeZone: string | undefined): string {
  try {
    if (timeZone) {
      return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    }
  } catch {
    /* fall through */
  }
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formValuesFrom(section: SectionResponseDto): ClassroomFormData {
  return {
    ...defaultClassroomFormData,
    courseId: section.courseId ?? '',
    academicYearId: section.academicYearId,
    termId: section.termId ?? '',
    sectionNumber: section.sectionNumber,
    sectionName: section.sectionName ?? '',
    maxEnrollment: section.maxEnrollment,
    primaryTeacherId: section.primaryTeacherId,
    // Roles are not stored yet; every stored co-teacher reads as an assistant.
    coTeachers: (section.coTeacherIds ?? []).map((staffId) => ({ staffId, role: 'AssistantTeacher' as const })),
    locationId: section.locationId ?? '',
  }
}

export interface ClassroomFormPageProps {
  mode: 'create' | 'edit'
  /** The stored classroom, on edit. */
  section?: SectionResponseDto
}

export function ClassroomFormPage({ mode, section }: ClassroomFormPageProps) {
  const { t } = useAcademicsI18n()
  const tp = useCallback((key: string, values?: Record<string, unknown>) => t(`classrooms.page.${key}`, values), [t])
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { courses } = useAllSchoolCourses(schoolId)
  const { data: years = [] } = useAcademicYears(schoolId)
  const { data: staffData } = useSchoolStaff(schoolId)
  const { data: roomData } = useSchoolLocations(schoolId)
  const { data: periodData } = useSchoolClassPeriods(schoolId)
  const { days } = useSchoolDays(schoolId)
  const createMutation = useCreateSection()
  const updateMutation = useUpdateSection()
  const saving = createMutation.isPending || updateMutation.isPending
  const [showDiscard, setShowDiscard] = useState(false)
  const [pendingSave, setPendingSave] = useState<ClassroomFormData | null>(null)
  const isEdit = mode === 'edit' && !!section
  // Closing ends every membership and reopening doesn't restore them; hidden until the backend lock is on.
  const canClose = useAcadFlag('acadSectionClosedLock')
  const selfId = isEdit ? section.sectionId : undefined
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const [effectiveDate, setEffectiveDate] = useState(today)

  const initialValues = useMemo<ClassroomFormData>(
    () => (isEdit ? formValuesFrom(section) : defaultClassroomFormData),
    // The form keeps its own state after mount; only the first values matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const form = useForm<ClassroomFormData>({
    resolver: zodResolver(classroomFormSchema),
    defaultValues: initialValues,
    mode: 'onTouched',
  })
  const { watch, setValue, getValues, reset, formState, handleSubmit, setError, control } = form
  const values = watch()
  const submitted = formState.submitCount > 0
  // Read during render: react-hook-form only tracks the formState fields a render reads.
  const isDirty = formState.isDirty
  const coTeacherRows = useFieldArray({ control, name: 'coTeachers' })

  const { data: terms = [] } = useGradingPeriods(schoolId, values.academicYearId, !!values.academicYearId)
  const { sections } = useAllSchoolSections(schoolId, values.academicYearId || undefined)

  useEffect(() => {
    classroomBackendPending('checks')
    if (isEdit) classroomBackendPending('impact')
  }, [isEdit])

  // A stored classroom's single period means every school day; the days arrive after the first render.
  const storedMeetingsKey = isEdit ? `${section.classPeriodId ?? ''}|${days.join(',')}` : ''
  const [initialMeetings, setInitialMeetings] = useState<ClassroomFormData['meetings']>([])
  useEffect(() => {
    if (!isEdit) return
    const stored = meetingsOf(section, days)
    setInitialMeetings(stored)
    // reset, not resetField: the timetable has no registered input, and the defaults must hold the
    // stored week so an untouched form stays clean.
    if (!formState.isDirty) reset({ ...formValuesFrom(section), meetings: stored })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedMeetingsKey])

  // Start in the current year once the years arrive.
  useEffect(() => {
    if (isEdit || getValues('academicYearId')) return
    const current = years.find((y) => y.isCurrent) ?? years.find((y) => y.status === 'active')
    if (current) setValue('academicYearId', current.yearId, { shouldDirty: false })
  }, [isEdit, years, getValues, setValue])

  const staff = useMemo(() => flattenStaffData(staffData), [staffData])
  const staffNames = useMemo(
    () => Object.fromEntries(staff.map((s) => [s.staffId, getStaffDisplayName(s)])),
    [staff],
  )
  const rooms = useMemo(() => (roomData?.items ?? []).filter((r) => r.isActive !== false), [roomData])
  const allPeriods = useMemo(
    () => [...(periodData?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime)),
    [periodData],
  )
  // Teaching periods are the rows; a break or lunch between them shows as a divider.
  const gridPeriods = useMemo<WeekGridPeriod[]>(() => {
    const rows: WeekGridPeriod[] = []
    let gap: string[] = []
    for (const p of allPeriods) {
      if (!p.isAcademic) {
        gap.push(`${p.classPeriodName} · ${p.startTime}–${p.endTime}`)
        continue
      }
      rows.push({
        id: p.periodId,
        label: p.classPeriodName,
        time: `${p.startTime}–${p.endTime}`,
        breakBefore: rows.length > 0 && gap.length > 0 ? gap.join(' · ') : undefined,
      })
      gap = []
    }
    return rows
  }, [allPeriods])
  const periodLabels = useMemo(() => Object.fromEntries(gridPeriods.map((p) => [p.id, p.label])), [gridPeriods])
  const dayLabels = useMemo(() => Object.fromEntries(days.map((d) => [d, tp(`days.${d}`)])), [days, tp])

  const activeCourses = useMemo(() => courses.filter((c) => c.isActive !== false), [courses])
  const course = courses.find((c) => c.courseId === values.courseId)
  const year = years.find((y) => y.yearId === values.academicYearId)
  const term = terms.find((p) => (p.termId ?? p.periodId) === values.termId)
  const room = rooms.find((r) => r.locationId === values.locationId)
  const courseGrades = course?.gradeLevels ?? []
  const coTeacherIds = values.coTeachers.map((c) => c.staffId).filter(Boolean)

  // Suggest the next free identifier while the field still holds the last suggestion. Once the person
  // edits it, even to empty, it is theirs: refilling a field they just cleared would join their typing to it.
  const used = identifiersInUse(sections, values.courseId, values.academicYearId, selfId)
  const lastSuggested = useRef('')
  const identifierIsCustom = (values.sectionNumber ?? '') !== lastSuggested.current
  const suggestedIdentifier = values.courseId
    ? suggestIdentifier(used, course?.courseName, courseGrades)
    : ''
  useEffect(() => {
    const current = getValues('sectionNumber')
    if (isEdit || !suggestedIdentifier || current !== lastSuggested.current || current === suggestedIdentifier) return
    lastSuggested.current = suggestedIdentifier
    setValue('sectionNumber', suggestedIdentifier, { shouldDirty: false, shouldValidate: submitted })
  }, [isEdit, suggestedIdentifier, getValues, setValue, submitted])

  const siblings = sections.filter((s) => s.courseId === values.courseId && s.isActive !== false && s.sectionId !== selfId)
  const ruleDraft = toRuleDraft({ ...values, coTeacherIds }, selfId)
  const busy = busyCells(ruleDraft, sections, days)
  const gridBusy: WeekBusyCell[] = busy.map((b) => ({
    dayId: b.dayId,
    periodId: b.periodId,
    reason: b.reason,
    label: b.reason === 'teacher' && ruleDraft.staffIds.length > 1 && b.staffId ? `${b.label} · ${staffNames[b.staffId] ?? ''}` : b.label,
  }))
  const loadOf = (staffId: string) => teacherLoad(staffId, ruleDraft, sections, days)

  const checkResults = evaluateClassroomChecks({
    mode: isEdit ? 'edit' : 'create',
    draft: { ...values, coTeacherIds },
    sections,
    selfId,
    enrolled: section?.currentEnrollment,
    schoolDays: days,
    course: course
      ? { courseName: course.courseName, isActive: course.isActive, periodsPerWeek: course.periodsPerWeek ?? undefined, gradeLevels: course.gradeLevels }
      : undefined,
    yearStatus: year?.status,
    roomSeats: room?.capacity,
    staffNames,
    dayLabels,
    periodLabels,
  })
  const checks = checkResults.map((c) => ({ id: c.id, status: c.status, label: tp(`checks.${c.key}`, c.values) }))
  const blocking = checks.filter((c) => c.status === 'error')
  const warnings = checks.filter((c) => c.status === 'warn')
  const identifierTaken = checkResults.find((c) => c.id === 'identifier' && c.status === 'error')

  const ruleErrors: ErrorSummaryItem[] = submitted
    ? blocking.map((c) => ({ fieldId: CHECK_FIELD[c.id] ?? 'meetings', message: String(c.label) }))
    : []
  const summaryErrors = submitted ? [...errorItems(formState.errors), ...ruleErrors] : []
  const fieldHasError = (field: string) =>
    field in formState.errors || ruleErrors.some((e) => e.fieldId === field)
  const stepState = (fields: readonly string[]): FormStepState => {
    if (submitted && fields.some(fieldHasError)) return 'error'
    const filled = fields
      .filter((f) => REQUIRED_FIELDS.includes(f as keyof ClassroomFormData))
      .every((f) => {
        const v = values[f as keyof ClassroomFormData]
        return v !== undefined && v !== ''
      })
    return filled && !fields.some(fieldHasError) ? 'done' : 'idle'
  }

  const goBack = () =>
    isEdit ? navigate({ to: `/classrooms/${section.sectionId}` }) : navigate({ to: '/classrooms', search: { tab: undefined } })
  const cancel = () => (isDirty ? setShowDiscard(true) : goBack())

  const save = async (data: ClassroomFormData) => {
    const everyDay = singlePeriodEveryDay(data.meetings, days)
    if (data.meetings.length > 0 && !everyDay) classroomBackendPending('meetings')
    if (data.coTeachers.length > 0) classroomBackendPending('staffRoles')
    if (data.educationalEnvironment !== 'Classroom' || data.instructionLanguage) classroomBackendPending('environment')
    const classPeriodId = everyDay ?? data.meetings[0]?.periodId
    if (isEdit) {
      if (datedChanges && effectiveDate !== today) classroomBackendPending('effectiveDate')
      const payload: UpdateSectionDto = {
        sectionNumber: data.sectionNumber.trim(),
        sectionName: data.sectionName?.trim() ?? '',
        primaryTeacherId: data.primaryTeacherId,
        // Always sent, so removing every co-teacher is saved rather than read as "no change".
        coTeacherIds: data.coTeachers.map((c) => c.staffId),
        locationId: data.locationId || undefined,
        classPeriodId,
        maxEnrollment: Number(data.maxEnrollment),
      }
      try {
        await updateMutation.mutateAsync({ sectionId: section.sectionId, schoolId: schoolId || section.schoolId, data: payload })
        goBack()
      } catch (err) {
        if (parseApiError(err).statusCode === 409) {
          setError('sectionNumber', { type: 'server', message: tp('errors.identifierTaken') })
        }
      }
      return
    }
    const payload: CreateSectionDto = {
      courseId: data.courseId,
      schoolId,
      academicYearId: data.academicYearId,
      termId: data.termId || undefined,
      sectionNumber: data.sectionNumber.trim(),
      sectionName: data.sectionName?.trim() || undefined,
      primaryTeacherId: data.primaryTeacherId,
      coTeacherIds: data.coTeachers.length > 0 ? data.coTeachers.map((c) => c.staffId) : undefined,
      locationId: data.locationId || undefined,
      classPeriodId,
      maxEnrollment: Number(data.maxEnrollment),
    }
    try {
      const created = await createMutation.mutateAsync(payload)
      if (created?.sectionId) navigate({ to: `/classrooms/${created.sectionId}` })
      else goBack()
    } catch (err) {
      // The server has the final word on identifiers: a 409 lands on the field even when the loaded list missed it.
      if (parseApiError(err).statusCode === 409) {
        setError('sectionNumber', { type: 'server', message: tp('errors.identifierTaken') })
      }
    }
  }

  const onValid = async (data: ClassroomFormData) => {
    if (blocking.length > 0) return
    if (warnings.length > 0) {
      setPendingSave(data)
      return
    }
    await save(data)
  }

  // Enter in a text field must not submit the form.
  const onFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    const target = event.target as HTMLElement
    if (event.key === 'Enter' && target.tagName !== 'TEXTAREA' && target.getAttribute('type') !== 'submit') {
      event.preventDefault()
    }
  }

  const setMeetings = (next: ClassroomFormData['meetings']) =>
    setValue('meetings', next, { shouldDirty: true, shouldValidate: submitted })
  const target = course?.periodsPerWeek ?? undefined
  const suggestTimes = () => {
    classroomBackendPending('availability')
    setMeetings(
      suggestMeetings(values.meetings, target ?? days.length, days, gridPeriods.map((p) => p.id), busy),
    )
  }

  const stateLabels = { done: tp('stepState.done'), error: tp('stepState.error') }
  const staffOptions = staff.map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) }))
  const teacherName = values.primaryTeacherId ? staffNames[values.primaryTeacherId] : undefined
  const identifier = values.sectionNumber?.trim() || ''
  // Schools name classrooms "7A" or "Grade 10 Section B"; only a short one fits the tile and the timetable cells.
  const shortIdentifier = identifier && identifier.length <= 4 ? identifier : undefined
  // An identifier like "Grade 6 English A" already names the course; don't prefix it again.
  const withCourse = (name: string | undefined, id: string) =>
    name && id.toLowerCase().includes(name.toLowerCase()) ? id : [name, id].filter(Boolean).join(' ')
  const displayName = values.sectionName?.trim() || withCourse(course?.courseName, identifier)
  const initialDisplayName =
    section?.sectionName?.trim() || withCourse(section?.courseName, section?.sectionNumber ?? '')
  const meetingDays = new Set(values.meetings.map((m) => m.dayId))
  const clashDays = new Set(
    busy
      .filter((b) => values.meetings.some((m) => m.dayId === b.dayId && m.periodId === b.periodId))
      .map((b) => b.dayId),
  )

  const roomName = (id?: string) => (id ? (rooms.find((r) => r.locationId === id)?.roomNumber ?? id) : '—')
  const peopleNames = (ids: string[]) => (ids.length ? ids.map((id) => staffNames[id] ?? id).join(', ') : '—')
  const weekText = (meetings: ClassroomFormData['meetings']) =>
    meetings.length
      ? days
          .filter((d) => meetings.some((m) => m.dayId === d))
          .map((d) => `${dayLabels[d]} ${meetings.filter((m) => m.dayId === d).map((m) => periodLabels[m.periodId] ?? m.periodId).join(', ')}`)
          .join(' · ')
      : '—'
  const changes = isEdit
    ? [
        { field: 'sectionNumber', label: tp('fields.identifier'), before: initialValues.sectionNumber || '—', after: identifier || '—' },
        { field: 'sectionName', label: tp('fields.name'), before: initialValues.sectionName?.trim() || '—', after: values.sectionName?.trim() || '—' },
        { field: 'maxEnrollment', label: tp('fields.capacity'), before: String(initialValues.maxEnrollment), after: String(values.maxEnrollment ?? '') },
        { field: 'primaryTeacherId', label: tp('fields.teacherOfRecord'), before: peopleNames([initialValues.primaryTeacherId]), after: peopleNames([values.primaryTeacherId].filter(Boolean)) },
        { field: 'coTeachers', label: tp('fields.coTeachers'), before: peopleNames(initialValues.coTeachers.map((c) => c.staffId)), after: peopleNames(coTeacherIds) },
        { field: 'locationId', label: tp('fields.room'), before: roomName(initialValues.locationId), after: roomName(values.locationId) },
        { field: 'meetings', label: tp('fields.week'), before: weekText(initialMeetings), after: weekText(values.meetings) },
      ].filter((c) => c.before !== c.after)
    : []
  // Teacher, room and timetable changes are the ones Ed-Fi dates (StaffSectionAssociation, the section's periods).
  const datedChanges = changes.some((c) => ['primaryTeacherId', 'coTeachers', 'locationId', 'meetings'].includes(c.field))
  const enrolled = section?.currentEnrollment ?? 0

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <button
        type="button"
        onClick={cancel}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {isEdit ? tp('backToClassroom') : tp('backToClassrooms')}
      </button>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
        {isEdit ? tp('editTitle', { name: initialDisplayName }) : tp('createTitle')}
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{isEdit ? tp('editLede') : tp('createLede')}</p>

      <FormProvider {...form}>
        <form noValidate onSubmit={handleSubmit(onValid)} onKeyDown={onFormKeyDown} aria-label={isEdit ? tp('editTitle', { name: initialDisplayName }) : tp('createTitle')} className="mt-6">
          <GuidedFormLayout
            rail={
              <SummaryRail
                label={tp('summary.label')}
                eyebrow={isEdit ? tp('summary.editing') : tp('summary.newClassroom')}
                title={displayName || tp('summary.untitled')}
                preview={
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-[rgb(var(--crayon-violet-soft))] text-lg font-bold text-[rgb(var(--crayon-violet-ink))]"
                      >
                        {shortIdentifier ?? <School className="h-5 w-5" />}
                      </span>
                      <p className="text-sm text-[rgb(var(--text-secondary))]">
                        {[
                          courseGrades.length ? tp('summary.grades', { grades: courseGrades.join(', ') }) : null,
                          year?.name,
                          term?.name ?? (year ? tp('fields.fullYear') : null),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <p className="flex items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
                      <User className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                      {teacherName
                        ? coTeacherIds.length > 0
                          ? tp('summary.teacherWithCo', { name: teacherName, count: coTeacherIds.length })
                          : teacherName
                        : tp('summary.noTeacher')}
                    </p>
                    <p className="flex items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
                      <DoorOpen className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                      {room ? room.roomNumber : tp('summary.noRoom')}
                    </p>
                    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
                      {days.map((d) => (
                        <span
                          key={d}
                          className={
                            clashDays.has(d)
                              ? 'grid h-5 place-items-center rounded bg-[rgb(var(--state-danger-bg))] text-xs font-semibold text-[rgb(var(--state-danger-fg))]'
                              : meetingDays.has(d)
                                ? 'grid h-5 place-items-center rounded bg-[rgb(var(--crayon-violet-soft))] text-xs font-semibold text-[rgb(var(--crayon-violet-ink))]'
                                : 'grid h-5 place-items-center rounded bg-[rgb(var(--background-tertiary))] text-xs text-[rgb(var(--text-tertiary))]'
                          }
                        >
                          {dayLabels[d]}
                        </span>
                      ))}
                    </div>
                    <p className="sr-only">
                      {tp('summary.meetsOn', { days: days.filter((d) => meetingDays.has(d)).map((d) => dayLabels[d]).join(', ') || '—' })}
                    </p>
                  </div>
                }
                checksTitle={tp('summary.checks')}
                checks={<CheckList label={tp('summary.checks')} items={checks} />}
                changesTitle={isEdit ? tp('summary.changes') : undefined}
                changes={
                  isEdit ? (
                    <div className="flex flex-col gap-3">
                      <ChangeDiff
                        rows={changes}
                        emptyLabel={tp('summary.noChanges')}
                        wasLabel={tp('summary.was')}
                        nowLabel={tp('summary.now')}
                      />
                      {datedChanges && (
                        <DateInput
                          id="effectiveDate"
                          label={tp('fields.effectiveDate')}
                          value={effectiveDate}
                          onChange={(d) => setEffectiveDate(d || today)}
                          calendarSystem={regional?.calendarSystem ?? 'gregorian'}
                          today={today}
                        />
                      )}
                      {datedChanges && (
                        <p className="text-xs text-[rgb(var(--text-tertiary))]">{tp('fields.effectiveDateHelp')}</p>
                      )}
                    </div>
                  ) : undefined
                }
                actions={
                  <>
                    <Button type="submit" isLoading={saving} disabled={saving}>
                      {isEdit ? tp('summary.save') : tp('summary.create')}
                    </Button>
                    <Button type="button" variant="ghost" onClick={cancel} disabled={saving}>
                      {tp('summary.cancel')}
                    </Button>
                  </>
                }
                footnote={isEdit ? tp('summary.editNote') : tp('summary.createNote')}
              />
            }
          >
            <ErrorSummary title={tp('errors.summaryTitle', { total: summaryErrors.length })} errors={summaryErrors} />

            <FormStep
              number={1}
              accent="violet"
              title={tp('steps.course.title')}
              description={tp('steps.course.description')}
              state={stepState(STEP_FIELDS.course)}
              stateLabels={stateLabels}
            >
              {isEdit ? (
                <>
                  <div className="flex items-start gap-2.5 rounded-lg bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-sm text-[rgb(var(--text-secondary))]">
                    <Lock className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                    <span>
                      <b className="font-semibold text-[rgb(var(--text-primary))]">{tp('fields.lockedTitle')}</b>{' '}
                      {tp('fields.lockedBody', { count: enrolled, course: course?.courseName ?? section.courseName ?? '', year: year?.name ?? '' })}
                    </span>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <LockedValue label={tp('fields.course')} value={course ? `${course.courseName} · ${course.courseCode}` : (section.courseName ?? '—')} reason={tp('fields.lockedReason')} />
                    <LockedValue label={tp('fields.year')} value={year?.name ?? '—'} reason={tp('fields.lockedReason')} />
                    <LockedValue label={tp('fields.term')} value={term?.name ?? tp('fields.fullYear')} reason={tp('fields.lockedReason')} />
                  </div>
                </>
              ) : (
                <>
                <SelectField
                  name="courseId"
                  label={tp('fields.course')}
                  placeholder={tp('fields.coursePlaceholder')}
                  options={activeCourses.map((c) => ({ value: c.courseId, label: `${c.courseName} · ${c.courseCode}` }))}
                  helperText={
                    course
                      ? [
                          courseGrades.length ? tp('summary.grades', { grades: courseGrades.join(', ') }) : null,
                          course.periodsPerWeek ? tp('fields.periodsPerWeek', { count: course.periodsPerWeek }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : undefined
                  }
                  required
                />
                <div className="grid gap-4 md:grid-cols-2">
                  <SelectField
                    name="academicYearId"
                    label={tp('fields.year')}
                    options={years.map((y) => ({ value: y.yearId, label: y.isCurrent ? tp('fields.currentYear', { name: y.name }) : y.name }))}
                    required
                  />
                  <SelectField
                    name="termId"
                    label={tp('fields.term')}
                    placeholder={tp('fields.fullYear')}
                    options={terms.map((p) => ({ value: p.termId ?? p.periodId ?? '', label: p.name }))}
                    helperText={tp('fields.termHelp')}
                    clearable
                  />
                </div>
                </>
              )}
              {course && (
                <>
                  <div>
                    <p className="mb-2 text-sm font-medium text-[rgb(var(--text-primary))]">
                      {siblings.length > 0
                        ? tp('fields.siblings', { course: course.courseName, count: siblings.length })
                        : tp('fields.noSiblings', { course: course.courseName })}
                    </p>
                    {siblings.length > 0 && (
                      <ul className="flex flex-col gap-1.5">
                        {siblings.map((s) => (
                          <li
                            key={s.sectionId}
                            className="flex items-center gap-3 rounded-lg bg-[rgb(var(--background-tertiary))] px-3 py-2 text-sm"
                          >
                            <span className="font-semibold text-[rgb(var(--text-primary))]">{s.sectionNumber}</span>
                            <span className="min-w-0 flex-1 truncate text-[rgb(var(--text-secondary))]">
                              {s.primaryTeacherName ?? staffNames[s.primaryTeacherId] ?? ''}
                            </span>
                            <span className="tabular-nums text-[rgb(var(--text-tertiary))]">
                              {s.currentEnrollment} / {s.maxEnrollment}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <InlineAlert
                    variant="info"
                    title={
                      courseGrades.length > 0
                        ? tp('fields.gradesNoteTitle', { grades: courseGrades.join(', ') })
                        : tp('fields.gradesNoteMissing')
                    }
                  >
                    {tp('fields.gradesNoteBody', { course: course.courseName })}
                  </InlineAlert>
                </>
              )}
            </FormStep>

            <FormStep
              number={2}
              accent="violet"
              title={tp('steps.name.title')}
              description={tp('steps.name.description')}
              state={stepState(STEP_FIELDS.name)}
              stateLabels={stateLabels}
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <TextField
                    name="sectionNumber"
                    label={tp('fields.identifier')}
                    helperText={
                      isEdit
                        ? tp('fields.identifierEdit')
                        : identifierIsCustom
                          ? tp('fields.identifierCustom')
                          : tp('fields.identifierSuggested')
                    }
                    required
                  />
                  <p
                    className={
                      identifier && isVagueIdentifier(identifier)
                        ? 'mt-2 flex items-start gap-1.5 rounded-md bg-[rgb(var(--state-warning-bg))] px-2.5 py-1.5 text-xs text-[rgb(var(--state-warning-fg))]'
                        : 'mt-2 flex items-start gap-1.5 rounded-md bg-[rgb(var(--crayon-violet-soft)/0.6)] px-2.5 py-1.5 text-xs text-[rgb(var(--text-secondary))]'
                    }
                  >
                    <Lightbulb className="mt-px h-3.5 w-3.5 flex-none" aria-hidden="true" />
                    <span>
                      {identifier && isVagueIdentifier(identifier)
                        ? tp('fields.identifierVague', { identifier })
                        : tp('fields.identifierTip')}
                    </span>
                  </p>
                  {identifierTaken && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-medium text-[rgb(var(--state-danger-fg))]">
                        {tp('fields.identifierTaken', { identifier: identifierTaken.values?.identifier })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setValue('sectionNumber', identifierTaken.values?.suggestion ?? '', { shouldDirty: true, shouldValidate: submitted })}
                        className="inline-flex items-center gap-1 rounded font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline"
                      >
                        <RotateCw className="h-3 w-3" aria-hidden="true" />
                        {tp('fields.useIdentifier', { identifier: identifierTaken.values?.suggestion })}
                      </button>
                    </div>
                  )}
                </div>
                <TextField
                  name="sectionName"
                  label={tp('fields.name')}
                  placeholder={displayName || undefined}
                  helperText={tp('fields.nameHelp')}
                />
                <TextField
                  name="maxEnrollment"
                  type="number"
                  label={tp('fields.capacity')}
                  helperText={room?.capacity ? tp('fields.capacityRoom', { seats: room.capacity }) : tp('fields.capacityHelp')}
                  required
                />
                <SelectField
                  name="educationalEnvironment"
                  label={tp('fields.environment')}
                  options={EDUCATIONAL_ENVIRONMENTS.map((e) => ({ value: e, label: tp(`environments.${ENVIRONMENT_KEY[e]}`) }))}
                />
                <SelectField
                  name="instructionLanguage"
                  label={tp('fields.language')}
                  placeholder={tp('fields.languagePlaceholder')}
                  options={INSTRUCTION_LANGUAGES.map((l) => ({ value: l, label: tp(`languages.${l}`) }))}
                  helperText={tp('fields.languageHelp')}
                  clearable
                />
              </div>
            </FormStep>

            <FormStep
              number={3}
              accent="violet"
              title={tp('steps.teachers.title')}
              description={tp('steps.teachers.description')}
              state={stepState(STEP_FIELDS.teachers)}
              stateLabels={stateLabels}
            >
              <div>
                <SelectField
                  name="primaryTeacherId"
                  label={tp('fields.teacherOfRecord')}
                  placeholder={tp('fields.teacherPlaceholder')}
                  options={staffOptions}
                  helperText={tp('fields.teacherOfRecordHelp')}
                  required
                />
                {values.primaryTeacherId && (
                  <LoadLine periods={loadOf(values.primaryTeacherId)} tp={tp} />
                )}
              </div>

              <div id="coTeachers" tabIndex={-1} className="flex flex-col gap-3">
                <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                  {tp('fields.coTeachers')}
                  <span className="ml-2 text-xs font-normal text-[rgb(var(--text-tertiary))]">{tp('fields.coTeachersHelp')}</span>
                </p>
                {coTeacherRows.fields.map((row, index) => (
                  <div key={row.id} className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_12rem_auto]">
                    <div>
                      <SelectField
                        name={`coTeachers.${index}.staffId`}
                        label={tp('fields.coTeacher', { number: index + 1 })}
                        placeholder={tp('fields.teacherPlaceholder')}
                        options={staffOptions}
                      />
                      {values.coTeachers[index]?.staffId && (
                        <LoadLine periods={loadOf(values.coTeachers[index].staffId)} tp={tp} />
                      )}
                    </div>
                    <SelectField
                      name={`coTeachers.${index}.role`}
                      label={tp('fields.role')}
                      options={CO_TEACHER_ROLES.map((r) => ({ value: r, label: tp(`roles.${r}`) }))}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="md:mt-7 text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--state-danger-bg))] hover:text-[rgb(var(--state-danger-fg))] focus-visible:text-[rgb(var(--state-danger-fg))]"
                      onClick={() => coTeacherRows.remove(index)}
                      aria-label={tp('fields.removeCoTeacher', { number: index + 1 })}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
                {coTeacherRows.fields.length < 5 && (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => coTeacherRows.append({ staffId: '', role: 'AssistantTeacher' })}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      {tp('fields.addCoTeacher')}
                    </Button>
                  </div>
                )}
              </div>
            </FormStep>

            <FormStep
              number={4}
              accent="violet"
              title={tp('steps.week.title')}
              description={tp('steps.week.description')}
              state={stepState(STEP_FIELDS.week)}
              stateLabels={stateLabels}
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <SelectField
                    name="locationId"
                    label={tp('fields.room')}
                    placeholder={tp('fields.roomPlaceholder')}
                    options={rooms.map((r) => ({
                      value: r.locationId,
                      label: [r.roomNumber, r.buildingName, r.capacity ? tp('fields.seats', { count: r.capacity }) : null]
                        .filter(Boolean)
                        .join(' · '),
                    }))}
                    clearable
                  />
                  {room?.capacity ? (
                    <p
                      className={
                        Number(values.maxEnrollment) > room.capacity
                          ? 'mt-1.5 text-xs font-medium text-[rgb(var(--state-warning-fg))]'
                          : 'mt-1.5 text-xs font-medium text-[rgb(var(--state-success-fg))]'
                      }
                    >
                      {Number(values.maxEnrollment) > room.capacity
                        ? tp('fields.roomShort', { seats: room.capacity, capacity: values.maxEnrollment })
                        : tp('fields.roomFits', { seats: room.capacity })}
                    </p>
                  ) : null}
                </div>
              </div>

              {gridPeriods.length === 0 ? (
                <InlineAlert variant="warning" title={tp('week.noPeriodsTitle')}>
                  {tp('week.noPeriodsBody')}
                </InlineAlert>
              ) : (
                <WeekGrid
                  id="meetings"
                  label={tp('week.label')}
                  days={days.map((d) => ({ id: d, label: dayLabels[d] }))}
                  periods={gridPeriods}
                  value={values.meetings}
                  onChange={setMeetings}
                  busy={gridBusy}
                  target={target}
                  placedTitle={shortIdentifier}
                  previous={isEdit ? initialMeetings : undefined}
                  accent="violet"
                  labels={{
                    thisClassroom: tp('week.thisClassroom'),
                    free: tp('week.free'),
                    noSchool: tp('week.noSchool'),
                    teacherBusy: tp('week.teacherBusy'),
                    roomBusy: tp('week.roomBusy'),
                    clash: tp('week.clash'),
                    previous: tp('week.previous'),
                    placed: (count, of) => (of ? tp('week.placedOf', { count, target: of }) : tp('week.placed', { count })),
                  }}
                  actions={
                    <Button type="button" variant="outline" size="sm" onClick={suggestTimes}>
                      <Sparkles className="h-4 w-4 text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true" />
                      {tp('week.suggest')}
                    </Button>
                  }
                />
              )}
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{tp('week.help')}</p>
            </FormStep>

            {isEdit && canClose && (
              <section
                aria-labelledby="close-classroom"
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[rgb(var(--state-danger-border)/0.5)] px-5 py-4"
              >
                <div className="min-w-0 flex-1">
                  <h2 id="close-classroom" className="text-base font-semibold text-[rgb(var(--text-primary))]">
                    {tp('close.title')}
                  </h2>
                  <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
                    {enrolled > 0
                      ? tp('close.blocked', { count: enrolled, course: course?.courseName ?? section.courseName ?? '' })
                      : tp('close.body')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={enrolled > 0}
                  onClick={() => classroomBackendPending('close', { everyClick: true })}
                  className="border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))] disabled:border-[rgb(var(--border-primary))] disabled:text-[rgb(var(--text-tertiary))]"
                >
                  {tp('close.action')}
                </Button>
              </section>
            )}
          </GuidedFormLayout>
        </form>
      </FormProvider>

      <ConfirmationDialog
        open={showDiscard}
        onClose={() => setShowDiscard(false)}
        onConfirm={goBack}
        title={isEdit ? tp('discard.editTitle') : tp('discard.title')}
        description={tp('discard.body')}
        confirmText={tp('discard.confirm')}
        cancelText={tp('discard.keep')}
        variant="destructive"
      />
      <ConfirmationDialog
        open={pendingSave !== null}
        onClose={() => setPendingSave(null)}
        onConfirm={async () => {
          const data = pendingSave
          setPendingSave(null)
          if (data) await save(data)
        }}
        title={isEdit ? tp('warnings.editTitle', { count: warnings.length }) : tp('warnings.title', { count: warnings.length })}
        description={warnings.map((w) => String(w.label)).join(' ')}
        confirmText={isEdit ? tp('warnings.editConfirm') : tp('warnings.confirm')}
        cancelText={tp('warnings.review')}
      />
    </div>
  )
}

function LoadLine({ periods, tp }: { periods: number; tp: (key: string, values?: Record<string, unknown>) => string }) {
  if (periods === 0) return null
  const over = periods > TEACHER_LOAD_LIMIT
  return (
    <p
      className={
        over
          ? 'mt-1.5 text-xs font-medium text-[rgb(var(--state-warning-fg))]'
          : 'mt-1.5 text-xs text-[rgb(var(--text-tertiary))]'
      }
    >
      {tp(over ? 'fields.loadOver' : 'fields.load', { periods, limit: TEACHER_LOAD_LIMIT })}
    </p>
  )
}
