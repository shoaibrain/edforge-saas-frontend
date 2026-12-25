/**
 * ClassroomFormPage — the full-page Add classroom and Edit classroom form
 * (/classrooms/create, /classrooms/:sectionId/edit).
 * A classroom is an Ed-Fi Section: one course, offered in a session, taught by
 * named staff, in a room, at set times. Four numbered steps and a summary rail
 * with live checks, on the guided-form primitives.
 *
 * Saving sends the weekly meetings, the staff with their Ed-Fi classroom
 * positions, the learning environment and the teaching language. The rail
 * answers at once from the loaded classrooms, then the server's dry run
 * (POST /sections/check) confirms or overrules each row.
 *
 * On edit, course, year and term are fixed: attendance and marks already
 * belong to them. Teacher, room and timetable changes take a start date
 * (today or earlier); earlier days keep the old assignment. Close classroom
 * opens the classroom's close step. The daily-register toggle shows and
 * saves only under acadRegisterSections.
 */
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  FormProvider,
  SelectField,
  TextField,
  ToggleField,
  useFieldArray,
  useForm,
  zodResolver,
  type UseFormReturn,
} from '@edforge/forms'
import { ReadOnlyFormNotice } from '../../common/ReadOnlyFormNotice'
import { Button, ChangeDiff, CheckList, DateInput, ErrorSummary, FormStep, GuidedFormLayout, InlineAlert, LockedValue, SummaryRail, WeekGrid, type ErrorSummaryItem, type FormStepState, type WeekBusyCell, type WeekGridPeriod, ConfirmSheet, useIsPhone } from '@edforge/ui'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { ArrowLeft, DoorOpen, Lightbulb, Lock, Plus, RotateCw, School, Sparkles, Trash2, User } from 'lucide-react'
import {
  CO_TEACHER_ROLES,
  EDUCATIONAL_ENVIRONMENTS,
  INSTRUCTION_LANGUAGES,
  classroomFormSchema,
  defaultClassroomFormData,
  type ClassroomFormData,
  type CoTeacherRole,
  type InstructionLanguage,
} from '../../../schemas/classroom.form'
import {
  DAY_IDS,
  busyCells,
  identifiersInUse,
  isVagueIdentifier,
  meetingsOf,
  sectionLabel,
  suggestIdentifier,
  suggestMeetings,
  teacherLoad,
  TEACHER_LOAD_LIMIT,
} from '../../../lib/classroom-rules'
import { evaluateClassroomChecks, toRuleDraft } from '../../../lib/classroom-checks'
import { sectionIssueText, sectionSaveRefusal, type SectionIssueContext } from '../../../lib/section-rule-messages'
import { longDate } from '../../../lib/school-date'
import type { SectionRuleField, SectionWave1 } from '../../../types/wave1'
import { sectionWriteFields, useClassroomServerChecks, type ImpactState } from './useClassroomServerChecks'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAllSchoolSections, useCreateSection, useUpdateSection } from '../../../hooks/useSections'
import { useAcademicYears, useGradingPeriods } from '../../../hooks/useSchool'
import { ENDED_EMPLOYMENT, flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../hooks/useStaff'
import { useSchoolBellSchedules, useSchoolClassPeriods, useSchoolLocations } from '../../../hooks/useScheduleResources'
import { gradeLabel } from '../people/PeopleViews'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ClassroomGuide } from '../../../lib/school/classroom-guide'
import { schoolToday } from '@edforge/date-utils'
import { isWithinSchoolHours } from '@aibrains/shared-types'

/** i18n keys for the Ed-Fi environment values, which carry spaces and slashes. */
const ENVIRONMENT_KEY: Record<(typeof EDUCATIONAL_ENVIRONMENTS)[number], string> = {
  Classroom: 'classroom',
  Laboratory: 'laboratory',
  'Virtual/Online': 'online',
  'Independent study': 'independentStudy',
}

const STEP_FIELDS = {
  course: ['courseId', 'academicYearId', 'termId'],
  name: ['sectionNumber', 'sectionName', 'maxEnrollment', 'educationalEnvironment', 'instructionLanguage', 'keepsDailyRegister'],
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
  identifierLock: 'sectionNumber',
  staff: 'coTeachers',
  teacherClash: 'meetings',
  roomClash: 'locationId',
  capacity: 'maxEnrollment',
  effectiveDate: 'effectiveDate',
}

/** The form field a server rule's field is shown on. */
const FORM_FIELD: Record<SectionRuleField, string> = {
  academicYearId: 'academicYearId',
  courseId: 'courseId',
  sectionNumber: 'sectionNumber',
  primaryTeacherId: 'primaryTeacherId',
  staff: 'coTeachers',
  locationId: 'locationId',
  meetings: 'meetings',
  maxEnrollment: 'maxEnrollment',
  effectiveDate: 'effectiveDate',
}

const isCoTeacherRole = (p: string): p is CoTeacherRole => (CO_TEACHER_ROLES as readonly string[]).includes(p)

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

function formValuesFrom(section: SectionWave1): ClassroomFormData {
  // Classrooms saved before positions existed list co-teacher ids only; they read as assistants.
  const coTeachers = section.staff?.length
    ? section.staff
        .filter((s) => s.classroomPosition !== 'TeacherOfRecord')
        .map((s) => ({ staffId: s.staffId, role: isCoTeacherRole(s.classroomPosition) ? s.classroomPosition : ('AssistantTeacher' as const) }))
    : (section.coTeacherIds ?? []).map((staffId) => ({ staffId, role: 'AssistantTeacher' as const }))
  const language = section.instructionLanguage
  return {
    ...defaultClassroomFormData,
    courseId: section.courseId ?? '',
    academicYearId: section.academicYearId,
    termId: section.termId ?? '',
    sectionNumber: section.sectionNumber,
    sectionName: section.sectionName ?? '',
    maxEnrollment: section.maxEnrollment,
    educationalEnvironment: section.educationalEnvironment ?? defaultClassroomFormData.educationalEnvironment,
    instructionLanguage: language && (INSTRUCTION_LANGUAGES as readonly string[]).includes(language) ? (language as InstructionLanguage) : undefined,
    primaryTeacherId: section.primaryTeacherId ?? '',
    coTeachers,
    locationId: section.locationId ?? '',
    keepsDailyRegister: section.keepsDailyRegister === true,
  }
}

/** The setup list a walk from Needs your attention returns to (a shell page). */
const SETUP_LIST_HREF = '/academics/setup'

export interface ClassroomFormPageProps {
  mode: 'create' | 'edit'
  /** The stored classroom, on edit. */
  section?: SectionWave1
  /** On create, the grade the person came from ("Add first class" on a grade): its courses are offered first. */
  grade?: string
  /** On edit, opened from the setup list's Needs your attention (#1068). */
  guide?: ClassroomGuide
}

// An identifier like "Grade 6 English A" already names the course; don't prefix it again.
const withCourse = (name: string | undefined, id: string) =>
  name && id.toLowerCase().includes(name.toLowerCase()) ? id : [name, id].filter(Boolean).join(' ')

export function ClassroomFormPage(props: ClassroomFormPageProps) {
  const { t } = useAcademicsI18n()
  const schedulingPerms = useResourcePermissions('scheduling')
  if (props.mode === 'edit' && !schedulingPerms.edit) {
    // Read-only roles open edit by URL or an old link: say so instead of a form
    // whose Save the server refuses. The page keeps its edit title.
    const section = props.section
    const name = section?.sectionName?.trim() || withCourse(section?.courseName, section?.sectionNumber ?? '')
    return (
      <ReadOnlyFormNotice
        title={name ? t('classrooms.page.editTitle', { name }) : t('classrooms.page.editTitleUnnamed')}
        message={t('classrooms.page.readOnlyEdit')}
        back={section ? { label: t('classrooms.page.backToClassroom'), href: `/classrooms/${section.sectionId}` } : { label: t('classrooms.page.backToClassrooms'), href: '/classrooms' }}
      />
    )
  }
  if (props.mode === 'create' && !schedulingPerms.create) {
    return (
      <ReadOnlyFormNotice
        title={t('classrooms.page.createTitle')}
        message={t('classrooms.page.readOnlyCreate')}
        back={{ label: t('classrooms.page.backToClassrooms'), href: '/classrooms' }}
      />
    )
  }
  return <ClassroomForm {...props} />
}

function ClassroomForm({ mode, section, grade, guide }: ClassroomFormPageProps) {
  const phone = useIsPhone()
  const { t } = useAcademicsI18n()
  const tp = useCallback((key: string, values?: Record<string, unknown>) => t(`classrooms.page.${key}`, values), [t])
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { courses, isLoading: coursesLoading } = useAllSchoolCourses(schoolId)
  const { data: years = [] } = useAcademicYears(schoolId)
  const yearLabel = useYearLabel()
  const { data: staffData, isSuccess: staffLoaded } = useSchoolStaff(schoolId)
  const { data: roomData } = useSchoolLocations(schoolId)
  const { data: periodData, isSuccess: periodsLoaded } = useSchoolClassPeriods(schoolId)
  const { data: bellData } = useSchoolBellSchedules(schoolId)
  const { days, hours } = useSchoolDays(schoolId)
  const createMutation = useCreateSection()
  const updateMutation = useUpdateSection()
  const saving = createMutation.isPending || updateMutation.isPending
  // Where to go once unsaved changes are discarded.
  const [leaveTo, setLeaveTo] = useState<(() => void) | null>(null)
  const [pendingSave, setPendingSave] = useState<ClassroomFormData | null>(null)
  const isEdit = mode === 'edit' && !!section
  // Closing ends every membership and reopening doesn't restore them; hidden until the backend lock is on.
  // The server takes a close from people who may delete classrooms.
  const closeFlag = useAcadFlag('acadSectionClosedLock')
  const schedPerms = useResourcePermissions('scheduling')
  const canClose = closeFlag && schedPerms.delete && section?.status !== 'closed'
  const registerOn = useAcadFlag('acadRegisterSections')
  const selfId = isEdit ? section.sectionId : undefined
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const [effectiveDate, setEffectiveDate] = useState(today)
  const [wantImpact, setWantImpact] = useState(false)
  const [saveRefused, setSaveRefused] = useState<string | null>(null)
  // Someone else saved this classroom after it was opened (409 SECTION_VERSION_CONFLICT).
  const [stale, setStale] = useState(false)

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

  // A stored classroom's single period means every school day; the days arrive after the first render.
  const storedMeetingsKey = isEdit ? `${section.meetings?.length ?? 0}|${section.classPeriodId ?? ''}|${days.join(',')}` : ''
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
  // Teaching periods are the rows; a break or lunch between them shows as a divider. The server
  // refuses a period outside school hours, so those are left out unless the classroom already meets in one.
  const usedPeriodIds = useMemo(() => new Set(initialMeetings.map((m) => m.periodId)), [initialMeetings])
  const gridPeriods = useMemo<WeekGridPeriod[]>(() => {
    const rows: WeekGridPeriod[] = []
    let gap: string[] = []
    for (const p of allPeriods) {
      const inHours = !hours || (isWithinSchoolHours(p.startTime, hours.startTime, hours.endTime) && isWithinSchoolHours(p.endTime, hours.startTime, hours.endTime))
      if (!inHours && !usedPeriodIds.has(p.periodId)) continue
      if (!p.isAcademic) {
        gap.push(`${p.classPeriodName} · ${p.startTime}–${p.endTime}`)
        continue
      }
      // The published shared-types this app pins predates `periodSet`.
      const periodSet = (p as { periodSet?: string }).periodSet?.trim()
      rows.push({
        id: p.periodId,
        label: periodSet ? tp('periodWithSet', { name: p.classPeriodName, set: periodSet }) : p.classPeriodName,
        time: `${p.startTime}–${p.endTime}`,
        breakBefore: rows.length > 0 && gap.length > 0 ? gap.join(' · ') : undefined,
      })
      gap = []
    }
    return rows
  }, [allPeriods, hours, usedPeriodIds, tp])
  const periodLabels = useMemo(() => Object.fromEntries(gridPeriods.map((p) => [p.id, p.label])), [gridPeriods])
  const dayLabels = useMemo(() => Object.fromEntries(days.map((d) => [d, tp(`days.${d}`)])), [days, tp])

  // A grade the person came from narrows the courses to that grade's, until they ask for all of them.
  const [gradeFilter, setGradeFilter] = useState(isEdit ? undefined : grade)
  const activeCourses = useMemo(() => {
    const live = courses.filter((c) => c.isActive !== false)
    return gradeFilter ? live.filter((c) => (c.gradeLevels ?? []).includes(gradeFilter)) : live
  }, [courses, gradeFilter])
  // One course for the grade: choose it, as the person would.
  useEffect(() => {
    if (!gradeFilter || coursesLoading || getValues('courseId') || activeCourses.length !== 1) return
    setValue('courseId', activeCourses[0].courseId, { shouldDirty: false })
  }, [gradeFilter, coursesLoading, activeCourses, getValues, setValue])
  // The bell has periods but none is a class period yet (a preset bell, never saved from the school day).
  const bellHasPeriods = (bellData?.items ?? []).some((b) => (b.classPeriods ?? []).some((p) => p.isAcademic !== false))
  const periodsMissing = periodsLoaded && allPeriods.length === 0
  const course = courses.find((c) => c.courseId === values.courseId)
  const year = years.find((y) => y.yearId === values.academicYearId)
  const yearName = yearLabel(year)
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

  const identifier = values.sectionNumber?.trim() || ''
  const roomName = (id?: string) => (id ? (rooms.find((r) => r.locationId === id)?.roomNumber ?? id) : '—')
  const peopleNames = (ids: string[]) => (ids.length ? ids.map((id) => staffNames[id] ?? id).join(', ') : '—')
  const coTeacherText = (rows: ClassroomFormData['coTeachers']) => {
    const named = rows.filter((c) => c.staffId)
    return named.length ? named.map((c) => `${staffNames[c.staffId] ?? c.staffId} (${tp(`roles.${c.role}`)})`).join(', ') : '—'
  }
  const environmentText = (e: ClassroomFormData['educationalEnvironment']) => tp(`environments.${ENVIRONMENT_KEY[e]}`)
  const languageText = (l: ClassroomFormData['instructionLanguage']) => (l ? tp(`languages.${l}`) : '—')
  const yesNo = (on: boolean) => t(on ? 'yesNo.yes' : 'yesNo.no')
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
        { field: 'coTeachers', label: tp('fields.coTeachers'), before: coTeacherText(initialValues.coTeachers), after: coTeacherText(values.coTeachers) },
        { field: 'educationalEnvironment', label: tp('fields.environment'), before: environmentText(initialValues.educationalEnvironment), after: environmentText(values.educationalEnvironment) },
        { field: 'instructionLanguage', label: tp('fields.language'), before: languageText(initialValues.instructionLanguage), after: languageText(values.instructionLanguage) },
        { field: 'locationId', label: tp('fields.room'), before: roomName(initialValues.locationId), after: roomName(values.locationId) },
        { field: 'meetings', label: tp('fields.week'), before: weekText(initialMeetings), after: weekText(values.meetings) },
        ...(registerOn
          ? [{ field: 'keepsDailyRegister', label: tp('register.label'), before: yesNo(initialValues.keepsDailyRegister), after: yesNo(values.keepsDailyRegister) }]
          : []),
      ].filter((c) => c.before !== c.after)
    : []
  // Teacher, room and timetable changes are the ones Ed-Fi dates (StaffSectionAssociation, the section's periods).
  const datedChanges = changes.some((c) => ['primaryTeacherId', 'coTeachers', 'locationId', 'meetings'].includes(c.field))

  const server = useClassroomServerChecks({
    mode: isEdit ? 'edit' : 'create',
    schoolId,
    sectionId: selfId,
    storedIdentifier: section?.sectionNumber,
    values,
    schoolDays: days,
    effectiveDate: datedChanges ? effectiveDate : undefined,
    wantImpact,
  })
  // The server also counts classrooms the loaded list leaves out, so its busy periods win once they arrive.
  const busy = server.busy ?? busyCells(ruleDraft, sections, days)
  const gridBusy: WeekBusyCell[] = busy.map((b) => ({
    dayId: b.dayId,
    periodId: b.periodId,
    reason: b.reason,
    label: b.reason === 'teacher' && ruleDraft.staffIds.length > 1 && b.staffId ? `${b.label} · ${staffNames[b.staffId] ?? ''}` : b.label,
  }))
  const loadOf = (staffId: string) => teacherLoad(staffId, ruleDraft, sections, days)

  const issueContext: SectionIssueContext = {
    identifier: values.sectionNumber?.trim(),
    courseName: course?.courseName ?? section?.courseName,
    staffName: (id) => staffNames[id] ?? '',
    dayName: (n) => dayLabels[DAY_IDS[n]] ?? '',
    periodName: (id) => periodLabels[id] ?? allPeriods.find((p) => p.periodId === id)?.classPeriodName ?? '',
    classroomName: (id) => {
      const other = sections.find((s) => s.sectionId === id)
      return other ? sectionLabel(other) : ''
    },
  }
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
    server: server.rules,
    identifierServer: server.identifier,
    identifierLock: server.identifierLock,
  })
  const checks = checkResults.map((c) => ({
    id: c.id,
    status: c.status,
    label: c.issue ? sectionIssueText(c.issue, t, issueContext) : tp(`checks.${c.key}`, c.values),
  }))
  const blocking = checks.filter((c) => c.status === 'error')
  const warnings = checks.filter((c) => c.status === 'warn')
  const identifierTaken = checkResults.find((c) => c.id === 'identifier' && c.status === 'error')
  const effectiveDateIssue = checks.find((c) => c.id === 'effectiveDate' && c.status === 'error')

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
  // In a walk from Needs your attention, a save or skip opens the next class, and the last returns to the list.
  const goOn = () => {
    if (!guide) return goBack()
    if (guide.next) return navigate({ to: `/classrooms/${guide.next}/edit`, search: { focus: guide.focus, queue: guide.queue } as never })
    navigateApp(SETUP_LIST_HREF)
  }
  const focusReady = staffLoaded && periodsLoaded
  useEffect(() => {
    if (!guide?.focus || !focusReady) return
    const step = document.getElementById(`classroom-step-${guide.focus}`)
    if (!step) return
    step.scrollIntoView({ block: 'start' })
    step.querySelector<HTMLElement>('input, select, button, [tabindex]:not([tabindex="-1"])')?.focus({ preventScroll: true })
  }, [guide?.focus, focusReady])
  const leave = (go: () => void) => (isDirty ? setLeaveTo(() => go) : go())
  const cancel = () => leave(goBack)
  const openClose = () => leave(() => navigate({ to: `/classrooms/${section?.sectionId}`, search: { mode: 'close' } as never }))

  // A refused save marks the field it was refused for; the mutation hook also says it in a toast.
  const markRefusal = (err: unknown) => {
    const refusal = sectionSaveRefusal(err)
    if (refusal.kind === 'closed') setSaveRefused(tp('checks.sectionClosed'))
    setStale(refusal.kind === 'stale')
    if (refusal.kind === 'staffEnded') {
      const name = refusal.staffId ? (staffNames[refusal.staffId] || refusal.staffId) : tp('fields.teacherOfRecord')
      const message = tp('errors.staffEmploymentEnded', { name })
      const coIndex = refusal.staffId ? values.coTeachers.findIndex((c) => c.staffId === refusal.staffId) : -1
      const field = coIndex >= 0 ? (`coTeachers.${coIndex}.staffId` as keyof ClassroomFormData) : 'primaryTeacherId'
      setError(field, { type: 'server', message })
      return
    }
    if (refusal.kind !== 'rule') return
    const { issue } = refusal
    const message = issue.code === 'SECTION_IDENTIFIER_TAKEN' ? tp('errors.identifierTaken') : sectionIssueText(issue, t, issueContext)
    setError((issue.field ? FORM_FIELD[issue.field] : 'meetings') as keyof ClassroomFormData, { type: 'server', message })
  }

  const save = async (data: ClassroomFormData) => {
    setSaveRefused(null)
    setStale(false)
    const fields = {
      ...sectionWriteFields(data, days),
      ...(registerOn && { keepsDailyRegister: data.keepsDailyRegister }),
    }
    if (isEdit) {
      try {
        await updateMutation.mutateAsync({
          sectionId: section.sectionId,
          schoolId: schoolId || section.schoolId,
          data: {
            sectionNumber: data.sectionNumber.trim(),
            sectionName: data.sectionName?.trim() ?? '',
            primaryTeacherId: data.primaryTeacherId,
            locationId: data.locationId || undefined,
            maxEnrollment: Number(data.maxEnrollment),
            ...fields,
            ...(datedChanges && { effectiveDate }),
            ...(typeof section.version === 'number' && { expectedVersion: section.version }),
          },
        })
        goOn()
      } catch (err) {
        markRefusal(err)
      }
      return
    }
    try {
      const created = await createMutation.mutateAsync({
        courseId: data.courseId,
        schoolId,
        academicYearId: data.academicYearId,
        termId: data.termId || undefined,
        sectionNumber: data.sectionNumber.trim(),
        sectionName: data.sectionName?.trim() || undefined,
        primaryTeacherId: data.primaryTeacherId,
        locationId: data.locationId || undefined,
        maxEnrollment: Number(data.maxEnrollment),
        ...fields,
        meetings: fields.meetings?.length ? fields.meetings : undefined,
      })
      if (created?.sectionId) navigate({ to: `/classrooms/${created.sectionId}` })
      else goBack()
    } catch (err) {
      markRefusal(err)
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
    setMeetings(
      suggestMeetings(values.meetings, target ?? days.length, days, gridPeriods.map((p) => p.id), busy),
    )
  }

  const stateLabels = { done: tp('stepState.done'), error: tp('stepState.error') }
  const initialTeacherIds = useMemo(() => {
    if (!isEdit || !section) return new Set<string>()
    return new Set([section.primaryTeacherId, ...(section.coTeacherIds ?? [])].filter((id): id is string => Boolean(id)))
  }, [isEdit, section])
  const staffOptions = useMemo(() => {
    const opts = staff
      .filter((s) => !s.employmentStatus || !ENDED_EMPLOYMENT.has(s.employmentStatus))
      .map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) }))
    const included = new Set(opts.map((o) => o.value))
    for (const id of initialTeacherIds) {
      if (included.has(id)) continue
      const found = staff.find((s) => s.staffId === id)
      const name = found ? getStaffDisplayName(found) : (id === section?.primaryTeacherId ? section.primaryTeacherName : undefined) ?? id
      opts.unshift({ value: id, label: tp('fields.leftTeacher', { name }) })
    }
    return opts
  }, [staff, initialTeacherIds, section, tp])
  const teacherName = values.primaryTeacherId ? staffNames[values.primaryTeacherId] : undefined
  // Schools name classrooms "7A" or "Grade 10 Section B"; only a short one fits the tile and the timetable cells.
  const shortIdentifier = identifier && identifier.length <= 4 ? identifier : undefined
  const displayName = values.sectionName?.trim() || withCourse(course?.courseName, identifier)
  const initialDisplayName =
    section?.sectionName?.trim() || withCourse(section?.courseName, section?.sectionNumber ?? '')
  const meetingDays = new Set(values.meetings.map((m) => m.dayId))
  const clashDays = new Set(
    busy
      .filter((b) => values.meetings.some((m) => m.dayId === b.dayId && m.periodId === b.periodId))
      .map((b) => b.dayId),
  )

  const enrolled = section?.currentEnrollment ?? 0

  const suggestButton = (
    <Button type="button" variant="outline" size="sm" onClick={suggestTimes}>
      <Sparkles className="h-4 w-4 text-[rgb(var(--tint-ink))]" aria-hidden="true" />
      {tp('week.suggest')}
    </Button>
  )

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
                        className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-[rgb(var(--tint-soft))] text-lg font-bold text-[rgb(var(--tint-ink))]"
                      >
                        {shortIdentifier ?? <School className="h-5 w-5" />}
                      </span>
                      <p className="text-sm text-[rgb(var(--text-secondary))]">
                        {[
                          courseGrades.length ? tp('summary.grades', { grades: courseGrades.join(', ') }) : null,
                          yearName,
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
                                ? 'grid h-5 place-items-center rounded bg-[rgb(var(--tint-soft))] text-xs font-semibold text-[rgb(var(--tint-ink))]'
                                : 'grid h-5 place-items-center rounded bg-[rgb(var(--background-tertiary))] text-xs text-[rgb(var(--text-secondary))]'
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
                          max={today}
                          error={effectiveDateIssue ? String(effectiveDateIssue.label) : undefined}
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
            {guide?.position && (
              <InlineAlert variant="info" title={tp('guide.title', { at: guide.position.at, of: guide.position.of })}>
                <p>{tp(guide.focus === 'week' ? 'guide.bodyWeek' : 'guide.bodyTeachers')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => leave(goOn)} disabled={saving}>
                    {tp(guide.next ? 'guide.skip' : 'guide.skipLast')}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => leave(() => navigateApp(SETUP_LIST_HREF))} disabled={saving}>
                    {tp('guide.backToList')}
                  </Button>
                </div>
              </InlineAlert>
            )}
            {saveRefused && <InlineAlert variant="danger" title={saveRefused} />}
            {stale && (
              <InlineAlert variant="warning" title={tp('errors.stale.title')}>
                <p>{tp('errors.stale.body')}</p>
                <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => window.location.reload()}>
                  {tp('errors.stale.reload')}
                </Button>
              </InlineAlert>
            )}
            <ErrorSummary title={tp('errors.summaryTitle', { total: summaryErrors.length })} errors={summaryErrors} />

            <FormStep
              number={1}
             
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
                      {tp('fields.lockedBody', { count: enrolled, course: course?.courseName ?? section.courseName ?? '', year: yearName })}
                    </span>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <LockedValue label={tp('fields.course')} value={course ? `${course.courseName} · ${course.courseCode}` : (section.courseName ?? '—')} reason={tp('fields.lockedReason')} />
                    <LockedValue label={tp('fields.year')} value={yearName || '—'} reason={tp('fields.lockedReason')} />
                    <LockedValue label={tp('fields.term')} value={term?.name ?? tp('fields.fullYear')} reason={tp('fields.lockedReason')} />
                  </div>
                  <ImpactLine impact={server.impact} onShow={() => setWantImpact(true)} calendar={regional?.calendarSystem ?? 'gregorian'} tp={tp} />
                </>
              ) : (
                <>
                <SelectField
                  name="courseId"
                  label={tp('fields.course')}
                  placeholder={tp('fields.coursePlaceholder')}
                  options={activeCourses.map((c) => ({ value: c.courseId, label: `${c.courseName} · ${c.courseCode}` }))}
                  emptyMessage={gradeFilter ? tp('fields.noCoursesForGrade', { grade: gradeLabel(gradeFilter, t) }) : tp('fields.noCourses')}
                  emptyAction={coursesLoading ? undefined : { label: tp('fields.addCourse'), onSelect: () => leave(() => navigate({ to: '/curriculum/create' })) }}
                  helperText={
                    !course && gradeFilter
                      ? tp('fields.coursesForGrade', { grade: gradeLabel(gradeFilter, t) })
                      : course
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
                {gradeFilter && (
                  <button
                    type="button"
                    onClick={() => setGradeFilter(undefined)}
                    className="-mt-2 self-start text-sm font-semibold text-[rgb(var(--tint-ink))] underline"
                  >
                    {tp('fields.allCourses')}
                  </button>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <SelectField
                    name="academicYearId"
                    label={tp('fields.year')}
                    options={years.map((y) => ({ value: y.yearId, label: y.isCurrent ? tp('fields.currentYear', { name: yearLabel(y) }) : yearLabel(y) }))}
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
                              {s.primaryTeacherName ?? (s.primaryTeacherId ? staffNames[s.primaryTeacherId] : undefined) ?? ''}
                            </span>
                            <span className="tabular-nums text-[rgb(var(--text-secondary))]">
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
                        : 'mt-2 flex items-start gap-1.5 rounded-md bg-[rgb(var(--tint-soft)/0.6)] px-2.5 py-1.5 text-xs text-[rgb(var(--text-secondary))]'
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
                        className="inline-flex items-center gap-1 rounded font-semibold text-[rgb(var(--tint-ink))] hover:underline"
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
                {registerOn && (
                  <ToggleField name="keepsDailyRegister" label={tp('register.label')} description={tp('register.help')} size="sm" />
                )}
              </div>
            </FormStep>

            <FormStep
              number={3}
              id="classroom-step-teachers"
              className="scroll-mt-20"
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
                  emptyMessage={tp('fields.noStaff')}
                  emptyAction={staffLoaded ? { label: tp('fields.addStaff'), onSelect: () => leave(() => navigateApp('/people/staff/new')) } : undefined}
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
              id="classroom-step-week"
              className="scroll-mt-20"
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
                <InlineAlert
                  variant="warning"
                  title={tp(periodsMissing && bellHasPeriods ? 'week.bellNotLinkedTitle' : periodsMissing ? 'week.noPeriodsTitle' : 'week.noPeriodsInHoursTitle')}
                >
                  {tp(periodsMissing && bellHasPeriods ? 'week.bellNotLinkedBody' : periodsMissing ? 'week.noPeriodsBody' : 'week.noPeriodsInHoursBody')}{' '}
                  <button type="button" className="font-semibold underline" onClick={() => leave(() => navigateApp('/academics/setup/day'))}>
                    {tp('week.setUpPeriods')}
                  </button>
                </InlineAlert>
              ) : (
                // On a phone the five days keep a readable width and the grid scrolls inside its own box.
                <div className="flex flex-col gap-3">
                  {phone && <div className="flex justify-end">{suggestButton}</div>}
                  <div className="overflow-x-auto">
                    <div className="min-w-120">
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
                        actions={phone ? undefined : suggestButton}
                      />
                    </div>
                  </div>
                </div>
              )}
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{tp('week.help')}</p>
            </FormStep>

            {isEdit && canClose && (
              <section
                aria-labelledby="close-classroom"
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[rgb(var(--state-danger-border)/0.5)] px-5 py-4"
              >
                <div className="min-w-0 flex-1 basis-60">
                  <h2 id="close-classroom" className="text-base font-semibold text-[rgb(var(--text-primary))]">
                    {tp('close.title')}
                  </h2>
                  <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{tp('close.body')}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={openClose}
                  className="border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]"
                >
                  {tp('close.action')}
                </Button>
              </section>
            )}
          </GuidedFormLayout>
        </form>
      </FormProvider>

      <ConfirmSheet
        open={leaveTo !== null}
        onCancel={() => setLeaveTo(null)}
        onConfirm={() => {
          const go = leaveTo
          setLeaveTo(null)
          go?.()
        }}
        title={isEdit ? tp('discard.editTitle') : tp('discard.title')}
        body={tp('discard.body')}
        confirmLabel={tp('discard.confirm')}
        cancelLabel={tp('discard.keep')}
        tone="danger"
      />
      <ConfirmSheet
        open={pendingSave !== null}
        onCancel={() => setPendingSave(null)}
        onConfirm={async () => {
          const data = pendingSave
          setPendingSave(null)
          if (data) await save(data)
        }}
        title={isEdit ? tp('warnings.editTitle', { count: warnings.length }) : tp('warnings.title', { count: warnings.length })}
        body={warnings.map((w) => String(w.label)).join(' ')}
        confirmLabel={isEdit ? tp('warnings.editConfirm') : tp('warnings.confirm')}
        cancelLabel={tp('warnings.review')}
      />
    </div>
  )
}

function ImpactLine({
  impact,
  onShow,
  calendar,
  tp,
}: {
  impact: ImpactState
  onShow: () => void
  calendar: string
  tp: (key: string, values?: Record<string, unknown>) => string
}) {
  if (impact.status === 'ready') {
    const { enrolledStudents, attendanceDays, gradeRecords, classworkItems, firstRecordDate } = impact.data
    return (
      <p className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
        {tp('impact.summary', { students: enrolledStudents, days: attendanceDays, marks: gradeRecords, classwork: classworkItems })}
        {firstRecordDate ? ` ${tp('impact.since', { date: longDate(firstRecordDate, calendar) })}` : ''}
      </p>
    )
  }
  if (impact.status === 'failed') return <p className="text-sm text-[rgb(var(--state-danger-fg))]">{tp('impact.failed')}</p>
  return (
    <div>
      <Button type="button" variant="ghost" size="sm" onClick={onShow} isLoading={impact.status === 'loading'}>
        {tp('impact.show')}
      </Button>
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
