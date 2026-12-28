/**
 * CourseFormPage — the full-page Add course and Edit course form
 * (/curriculum/create, /curriculum/:courseId/edit), built on the guided-form
 * primitives: four numbered steps and a summary rail with live checks.
 *
 * The rail and the fields show the server's checks as the person types: the
 * course rules (POST /courses/validate), the code check on create
 * (GET /courses/code-availability) and, on edit, what the change touches
 * (GET /courses/:id/impact), which also locks grades whose students sit in
 * active classrooms. The grade picker says where the curriculum teaches the
 * subject (GET /grade-level-rules). While `acadStandards` is on, the extras
 * step also picks the standards the course covers from the catalogue.
 */
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import {
  FormProvider,
  NativeSelectField,
  TextField,
  TextareaField,
  useForm,
  useTenantContext,
  zodResolver,
  type UseFormReturn,
} from '@edforge/forms'
import {
  Button,
  ChangeDiff,
  CheckList,
  ChipMultiSelect,
  ErrorSummary,
  FormStep,
  GuidedFormLayout,
  InlineAlert,
  LockedValue,
  OptionCardGroup,
  SummaryRail,
  type ChipOption,
  type ErrorSummaryItem,
  type FormStepState,
} from '@edforge/ui'
import { ArrowLeft, RotateCw } from 'lucide-react'
import { getArchetypeDefaults, type AcademicSubjectDescriptor } from '@aibrains/shared-types'
import {
  ACADEMIC_SUBJECT_OPTIONS,
  COURSE_TYPE_OPTIONS,
  CREDIT_TYPE_OPTIONS,
  CURRICULUM_OPTIONS,
  DURATION_OPTIONS,
  GRADE_LEVEL_OPTIONS,
  courseFormSchema,
  defaultCourseFormData,
  deriveSubjectAreaFromAcademicSubject,
  getAcademicSubjectLabel,
  getCourseTypeLabel,
  getCreditTypeLabel,
  getDurationLabel,
  type CourseFormData,
} from '../../../schemas/course.form'
import {
  allowedCreditTypes,
  defaultCreditType,
  freeCourseCode,
  isGradeInList,
  suggestCourseCode,
} from '../../../lib/course-rules'
import { courseTypesFor, curriculaFor } from '../../../lib/curriculum/archetype-options'
import { evaluateCourseChecks } from '../../../lib/course-checks'
import { courseIssueText, courseRefusal } from '../../../lib/course-rule-messages'
import { useAllSchoolCourses, useCreateCourse, useUpdateCourse } from '../../../hooks/useCourses'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { CourseResponseDto, CreateCourseDto, UpdateCourseDto } from '../../../services/academics.service'
import type { CourseRuleIssue, CourseStandardIds, GradeSectionCount } from '../../../types/wave1'
import { SubjectChip } from '../SubjectChip'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'
import { ReadOnlyFormNotice } from '../../common/ReadOnlyFormNotice'
import { MaterialsList, ObjectivesInput } from './CourseExtras'
import { CourseImpactNote, CurriculumPlacement, RuleIssues } from './CourseRuleNotes'
import { CourseStandardsPicker } from './CourseStandardsPicker'
import { useCourseServerChecks } from './useCourseServerChecks'

type CourseType = CourseFormData['courseType']

export interface CourseFormPageProps {
  mode: 'create' | 'edit'
  /** The stored course, on edit. */
  course?: CourseResponseDto
}

const STEP_FIELDS = {
  subject: ['academicSubject', 'curriculumRef', 'gradeLevels'],
  name: ['courseName', 'courseCode'],
  type: ['courseType', 'credits', 'creditType', 'periodsPerWeek', 'typicalDuration'],
  extras: ['description', 'objectives', 'stateSubjectCode', 'textbooks'],
} as const

const FORM_FIELDS: ReadonlySet<string> = new Set(['courseCode', 'courseName', 'gradeLevels', 'academicSubject', 'creditType', 'credits'])
const NO_GRADES: readonly GradeSectionCount[] = []

const REQUIRED_FIELDS: ReadonlyArray<keyof CourseFormData> = [
  'academicSubject',
  'gradeLevels',
  'courseName',
  'courseCode',
  'courseType',
  'credits',
  'typicalDuration',
]

function formValuesFrom(course: CourseResponseDto): CourseFormData {
  return {
    courseCode: course.courseCode,
    courseName: course.courseName,
    academicSubject: course.academicSubject as AcademicSubjectDescriptor,
    courseType: course.courseType,
    creditType: course.creditType ?? undefined,
    credits: course.credits,
    typicalDuration: course.typicalDuration,
    gradeLevels: course.gradeLevels,
    description: course.description ?? '',
    objectives: course.objectives ?? [],
    curriculumRef: course.curriculumRef ?? undefined,
    stateSubjectCode: course.stateSubjectCode ?? '',
    textbooks: (course.textbooks ?? []).map((m) => ({
      type: m.type,
      title: m.title,
      author: m.author ?? '',
      isbn: m.isbn ?? '',
      isRequired: m.isRequired ?? true,
    })),
    periodsPerWeek: course.periodsPerWeek ?? undefined,
  }
}

/** Field errors as ErrorSummary items; nested material errors keep their field path as the id. */
function errorItems(errors: UseFormReturn<CourseFormData>['formState']['errors']): ErrorSummaryItem[] {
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

const cleanText = (value: string | undefined) => (value && value.trim() ? value.trim() : undefined)

const NO_IDS: readonly string[] = []
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id))

export function CourseFormPage(props: CourseFormPageProps) {
  const { t } = useAcademicsI18n()
  const perms = useResourcePermissions('courses')
  const allowed = props.mode === 'create' ? perms.create : perms.edit
  if (!allowed) {
    // Read-only roles reach this page by URL: say so instead of a form whose
    // save the server refuses. An edit page keeps its edit title.
    const course = props.mode === 'edit' ? props.course : undefined
    const name = course?.courseName?.trim() || course?.courseCode?.trim()
    return (
      <ReadOnlyFormNotice
        title={
          name
            ? t('curriculumModule.coursePage.editTitle', { name })
            : t(course ? 'curriculumModule.coursePage.editTitleUnnamed' : 'curriculumModule.coursePage.createTitle')
        }
        message={t('curriculumModule.coursePage.readOnly')}
        back={
          course
            ? { label: t('curriculumModule.coursePage.backToCourse'), href: `/academics/curriculum/${course.courseId}` }
            : { label: t('curriculumModule.coursePage.backToCurriculum'), href: '/academics/curriculum?tab=courses' }
        }
      />
    )
  }
  return <CourseForm {...props} />
}

function CourseForm({ mode, course }: CourseFormPageProps) {
  const { t } = useAcademicsI18n()
  const tp = useCallback(
    (key: string, values?: Record<string, unknown>) => t(`curriculumModule.coursePage.${key}`, values),
    [t],
  )
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || course?.schoolId || ''
  const archetype = useTenantContext().archetype ?? undefined
  const { options: schoolGradeOptions } = useSchoolEnabledGradeOptions(schoolId || null)
  const { courses } = useAllSchoolCourses(schoolId)
  const createMutation = useCreateCourse()
  const updateMutation = useUpdateCourse()
  const saving = createMutation.isPending || updateMutation.isPending
  const [showDiscard, setShowDiscard] = useState(false)
  const pickStandards = useAcadFlag('acadStandards')
  const storedStandardIds = (course as (CourseResponseDto & CourseStandardIds) | undefined)?.learningStandardIds ?? NO_IDS
  const [standardIds, setStandardIds] = useState<string[]>([...storedStandardIds])
  const standardsChanged = !sameIds(standardIds, storedStandardIds)

  const curriculumDefault = useMemo(() => {
    if (!archetype) return undefined
    try {
      return getArchetypeDefaults(archetype).primaryCurriculumRef as CourseFormData['curriculumRef']
    } catch {
      return undefined
    }
  }, [archetype])

  const initialValues = useMemo<CourseFormData>(
    () =>
      mode === 'edit' && course
        ? formValuesFrom(course)
        : ({ ...defaultCourseFormData, curriculumRef: curriculumDefault } as CourseFormData),
    // The form keeps its own state after mount; only the first values matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const form = useForm<CourseFormData>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: initialValues,
    mode: 'onTouched',
    // The error summary takes focus. react-hook-form would move it to the first field, again in a timeout.
    shouldFocusError: false,
  })
  const { watch, setValue, getValues, resetField, formState, handleSubmit, setError } = form
  const values = watch()
  const submitted = formState.submitCount > 0
  // Read during render: react-hook-form only tracks the formState fields a render reads.
  const isDirty = formState.isDirty

  // The governance profile can arrive after the first render.
  useEffect(() => {
    if (mode === 'create' && curriculumDefault && !getValues('curriculumRef')) {
      setValue('curriculumRef', curriculumDefault, { shouldDirty: false })
    }
  }, [mode, curriculumDefault, getValues, setValue])

  // Keep the suggested code in step with subject, grades and curriculum until the person edits it.
  const takenCodes = useMemo(() => courses.map((c) => c.courseCode), [courses])
  const codeIsCustom = Boolean(formState.dirtyFields.courseCode)
  const suggestedCode = freeCourseCode(
    suggestCourseCode({
      academicSubject: values.academicSubject,
      gradeLevels: values.gradeLevels,
      curriculumRef: values.curriculumRef,
    }),
    takenCodes,
  )
  useEffect(() => {
    if (mode !== 'create' || codeIsCustom || !suggestedCode) return
    if (suggestedCode !== getValues('courseCode')) {
      setValue('courseCode', suggestedCode, { shouldDirty: false, shouldValidate: submitted })
    }
  }, [mode, codeIsCustom, suggestedCode, getValues, setValue, submitted])

  const server = useCourseServerChecks({ mode, schoolId, courseId: course?.courseId, values })
  // The server also counts courses the loaded list leaves out, so its free code wins over ours.
  useEffect(() => {
    if (mode !== 'create' || codeIsCustom || !server.codeSuggestion) return
    setValue('courseCode', server.codeSuggestion, { shouldDirty: false, shouldValidate: submitted })
  }, [mode, codeIsCustom, server.codeSuggestion, setValue, submitted])

  // A course type allows only some credit types; move to its default when the current one stops fitting.
  const allowedCredit = values.courseType ? allowedCreditTypes(values.courseType) : []
  useEffect(() => {
    if (!values.courseType) return
    const current = getValues('creditType')
    if (!current) {
      // On edit an empty stored value stays empty until the person changes the type.
      if (mode === 'create') setValue('creditType', defaultCreditType(values.courseType), { shouldDirty: false })
      return
    }
    if (!allowedCreditTypes(values.courseType).includes(current)) {
      setValue('creditType', defaultCreditType(values.courseType), { shouldDirty: true })
    }
  }, [mode, values.courseType, getValues, setValue])

  const issues = useMemo(() => [...server.rules.errors, ...server.rules.warnings], [server.rules.errors, server.rules.warnings])
  const issuesFor = (...fields: string[]): CourseRuleIssue[] =>
    issues.filter((i) => i.code !== 'COURSE_CODE_TAKEN' && i.field !== undefined && fields.includes(i.field))
  const gradeIssues = issuesFor('gradeLevels')
  const typeIssues = issuesFor('credits', 'creditType')
  const outsideBand = useMemo(() => {
    const band = issues.find((i) => i.code === 'COURSE_GRADE_OUTSIDE_BAND')
    return band?.code === 'COURSE_GRADE_OUTSIDE_BAND' ? band.meta.outside : []
  }, [issues])
  const duplicate = issues.find((i) => i.code === 'COURSE_POSSIBLE_DUPLICATE')
  const duplicates = duplicate?.code === 'COURSE_POSSIBLE_DUPLICATE' ? duplicate.meta.matches : []
  const codeTakenBy = server.codeTakenById ? courses.find((c) => c.courseId === server.codeTakenById) : undefined
  const freeCode = server.codeSuggestion ?? suggestedCode
  const subjectArea = values.academicSubject ? deriveSubjectAreaFromAcademicSubject(values.academicSubject) : undefined

  const gradesInUse = server.impact?.status === 'ready' ? server.impact.data.activeSectionsByGrade : NO_GRADES
  const schoolGrades = useMemo<string[]>(() => schoolGradeOptions.map((o) => o.value), [schoolGradeOptions])
  const gradeChips: ChipOption[] = useMemo(() => {
    const chosen = values.gradeLevels ?? []
    const offered = new Set<string>(schoolGrades)
    const legacy = chosen
      .filter((g) => !offered.has(g))
      .map((g) => GRADE_LEVEL_OPTIONS.find((o) => o.value === g) ?? { value: g, label: g })
    const options: Array<{ value: string; label: string }> = [...schoolGradeOptions, ...legacy]
    return options.map((o) => {
      const inUse = chosen.includes(o.value) ? gradesInUse.find((g) => isGradeInList(o.value, [g.grade])) : undefined
      return {
        value: o.value,
        label: o.label,
        lockedReason: inUse ? tp('fields.gradeInUse', { count: inUse.sectionCount }) : undefined,
        warning: !offered.has(o.value)
          ? t('curriculumModule.form.outsideSchoolGradeRange')
          : outsideBand.includes(o.value)
            ? tp('checks.bandOutside', { grades: o.label })
            : undefined,
      }
    })
  }, [schoolGradeOptions, schoolGrades, values.gradeLevels, outsideBand, gradesInUse, t, tp])

  const checks = evaluateCourseChecks({ mode, draft: values, code: server.code, server: server.rules }).map((c) => ({
    id: c.id,
    status: c.status,
    label: c.issue ? courseIssueText(c.issue, t) : tp(`checks.${c.key}`, c.values),
  }))

  const fieldHasError = (field: string) => field in formState.errors
  const stepState = (fields: readonly string[], optional = false): FormStepState => {
    if (submitted && fields.some(fieldHasError)) return 'error'
    if (optional) return 'idle'
    const filled = fields
      .filter((f) => REQUIRED_FIELDS.includes(f as keyof CourseFormData))
      .every((f) => {
        const v = values[f as keyof CourseFormData]
        return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== ''
      })
    return filled && !fields.some(fieldHasError) ? 'done' : 'idle'
  }

  const summaryLine = [
    values.courseType ? getCourseTypeLabel(values.courseType) : null,
    values.credits !== undefined && `${values.credits}` !== '' ? tp('summary.credits', { value: values.credits }) : null,
    values.periodsPerWeek ? tp('summary.periods', { value: values.periodsPerWeek }) : null,
    values.typicalDuration ? getDurationLabel(values.typicalDuration) : null,
    values.gradeLevels?.length ? tp('summary.grades', { grades: values.gradeLevels.join(', ') }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const changes = useMemo(() => {
    if (mode !== 'edit') return []
    const before = initialValues
    const show = (field: keyof CourseFormData, v: unknown): string => {
      if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) return '—'
      if (field === 'academicSubject') return getAcademicSubjectLabel(String(v))
      if (field === 'courseType') return getCourseTypeLabel(String(v))
      if (field === 'creditType') return getCreditTypeLabel(String(v))
      if (field === 'typicalDuration') return getDurationLabel(String(v))
      if (field === 'curriculumRef') return CURRICULUM_OPTIONS.find((o) => o.value === v)?.label ?? String(v)
      if (Array.isArray(v)) return v.join(', ')
      return String(v)
    }
    const fields: Array<[keyof CourseFormData, string]> = [
      ['courseName', tp('fields.name')],
      ['academicSubject', tp('fields.subject')],
      ['curriculumRef', tp('fields.curriculum')],
      ['gradeLevels', tp('fields.grades')],
      ['courseType', tp('fields.courseType')],
      ['credits', tp('fields.credits')],
      ['creditType', tp('fields.creditType')],
      ['periodsPerWeek', tp('fields.periods')],
      ['typicalDuration', tp('fields.duration')],
      ['stateSubjectCode', tp('fields.stateCode')],
    ]
    return fields
      .filter(([field]) => show(field, before[field]) !== show(field, values[field]))
      .map(([field, label]) => ({ field, label, before: show(field, before[field]), after: show(field, values[field]) }))
  }, [mode, initialValues, values, tp])

  const goBack = () =>
    mode === 'edit' && course
      ? navigate({ to: '/curriculum/$courseId', params: { courseId: course.courseId }, search: { tab: undefined } })
      : navigate({ to: '/curriculum', search: { tab: 'courses' } })

  const cancel = () => (isDirty || standardsChanged ? setShowDiscard(true) : goBack())

  const onValid = async (data: CourseFormData) => {
    const subject = deriveSubjectAreaFromAcademicSubject(data.academicSubject)
    const textbooks = (data.textbooks ?? []).map((m) => ({
      ...m,
      author: cleanText(m.author),
      isbn: cleanText(m.isbn),
    }))
    const shared = {
      courseName: data.courseName.trim(),
      academicSubject: data.academicSubject,
      subjectArea: subject,
      courseType: data.courseType,
      creditType: data.creditType ?? defaultCreditType(data.courseType as CourseType),
      credits: Number(data.credits),
      typicalDuration: data.typicalDuration,
      gradeLevels: data.gradeLevels,
      description: cleanText(data.description),
      objectives: data.objectives && data.objectives.length > 0 ? data.objectives : undefined,
      periodsPerWeek: data.periodsPerWeek ?? undefined,
      curriculumRef: data.curriculumRef,
      stateSubjectCode: cleanText(data.stateSubjectCode),
      textbooks: textbooks.length > 0 ? textbooks : undefined,
      ...(pickStandards && standardsChanged && { learningStandardIds: standardIds }),
    }
    if (mode === 'create') {
      const payload: CreateCourseDto & CourseStandardIds = { ...shared, schoolId, courseCode: data.courseCode.trim() }
      try {
        const created = await createMutation.mutateAsync(payload)
        navigate({ to: '/curriculum/$courseId', params: { courseId: created.courseId }, search: { tab: undefined } })
      } catch (err) {
        markRefusal(err)
      }
      return
    }
    if (!course) return
    const payload: UpdateCourseDto & CourseStandardIds = shared
    try {
      await updateMutation.mutateAsync({ courseId: course.courseId, schoolId: schoolId || course.schoolId, data: payload })
      goBack()
    } catch (err) {
      markRefusal(err)
    }
  }

  // A refused save marks the field it was refused for; the mutation hook also says it in a toast.
  const markRefusal = (err: unknown) => {
    const issue = courseRefusal(err)
    if (issue?.field && FORM_FIELDS.has(issue.field)) {
      setError(issue.field as keyof CourseFormData, { type: 'server', message: courseIssueText(issue, t) })
    }
  }

  // Enter in a text field must not submit the form.
  const onFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    const target = event.target as HTMLElement
    if (event.key === 'Enter' && target.tagName !== 'TEXTAREA' && target.getAttribute('type') !== 'submit') {
      event.preventDefault()
    }
  }

  const summaryErrors = submitted ? errorItems(formState.errors) : []
  const stateLabels = { done: tp('stepState.done'), error: tp('stepState.error') }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <button
        type="button"
        onClick={cancel}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {mode === 'edit' ? tp('backToCourse') : tp('backToCurriculum')}
      </button>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
        {mode === 'edit' && course ? tp('editTitle', { name: course.courseName }) : tp('createTitle')}
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">
        {mode === 'edit' ? tp('editLede') : tp('createLede')}
      </p>

      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={handleSubmit(onValid)}
          onKeyDown={onFormKeyDown}
          aria-label={mode === 'edit' ? tp('editTitle', { name: course?.courseName ?? '' }) : tp('createTitle')}
          className="mt-6"
        >
          <GuidedFormLayout
            rail={
              <SummaryRail
                label={tp('summary.label')}
                eyebrow={mode === 'edit' ? tp('summary.editing') : tp('summary.newCourse')}
                title={values.courseName?.trim() || tp('summary.untitled')}
                preview={
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {values.courseCode && (
                        <span className="rounded-md bg-[rgb(var(--background-tertiary))] px-2 py-0.5 font-mono text-xs text-[rgb(var(--text-secondary))]">
                          {values.courseCode}
                        </span>
                      )}
                      {subjectArea && <SubjectChip subject={subjectArea} />}
                    </div>
                    {summaryLine && <p className="text-sm text-[rgb(var(--text-secondary))]">{summaryLine}</p>}
                  </>
                }
                checksTitle={tp('summary.checks')}
                checks={<CheckList label={tp('summary.checks')} items={checks} />}
                changesTitle={mode === 'edit' ? tp('summary.changes') : undefined}
                changes={
                  mode === 'edit' ? (
                    <>
                      <ChangeDiff
                        rows={changes}
                        emptyLabel={tp('summary.noChanges')}
                        wasLabel={tp('summary.was')}
                        nowLabel={tp('summary.now')}
                      />
                      <CourseImpactNote impact={server.impact} t={t} />
                    </>
                  ) : undefined
                }
                actions={
                  <>
                    <Button type="submit" isLoading={saving} disabled={saving}>
                      {mode === 'edit' ? tp('summary.save') : tp('summary.create')}
                    </Button>
                    <Button type="button" variant="ghost" onClick={cancel} disabled={saving}>
                      {tp('summary.cancel')}
                    </Button>
                  </>
                }
                footnote={mode === 'edit' ? tp('summary.editNote') : tp('summary.createNote')}
              />
            }
          >
            <ErrorSummary title={tp('errors.summaryTitle', { total: summaryErrors.length })} errors={summaryErrors} />

            <FormStep
              number={1}
              accent="violet"
              title={tp('steps.subject.title')}
              description={tp('steps.subject.description')}
              state={stepState(STEP_FIELDS.subject)}
              stateLabels={stateLabels}
            >
              {mode === 'edit' && !initialValues.academicSubject && (
                <InlineAlert variant="warning" title={t('curriculumModule.form.incompleteTitle')}>
                  {t('curriculumModule.form.incompleteDescription')}
                </InlineAlert>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <NativeSelectField
                    name="academicSubject"
                    label={tp('fields.subject')}
                    placeholder={tp('fields.subjectPlaceholder')}
                    options={ACADEMIC_SUBJECT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                    required
                  />
                </div>
                <NativeSelectField
                  name="curriculumRef"
                  label={tp('fields.curriculum')}
                  options={curriculaFor(CURRICULUM_OPTIONS, archetype, initialValues.curriculumRef).map((o) => ({ value: o.value, label: o.label }))}
                  helperText={tp('fields.curriculumHelp')}
                  clearable
                />
              </div>
              <div>
                <p id="gradeLevels-label" className="mb-2 text-sm font-medium text-[rgb(var(--text-primary))]">
                  {tp('fields.grades')} <span className="text-[rgb(var(--state-danger-fg))]" aria-hidden="true">*</span>
                  <span className="ml-2 text-xs font-normal text-[rgb(var(--text-tertiary))]">{tp('fields.gradesHelp')}</span>
                </p>
                <ChipMultiSelect
                  id="gradeLevels"
                  label={tp('fields.grades')}
                  accent="violet"
                  options={gradeChips}
                  value={values.gradeLevels ?? []}
                  invalid={fieldHasError('gradeLevels')}
                  describedBy={[fieldHasError('gradeLevels') && 'gradeLevels-error', gradeIssues.length > 0 && 'gradeLevels-rules'].filter(Boolean).join(' ') || undefined}
                  onChange={(next) => setValue('gradeLevels', next, { shouldDirty: true, shouldValidate: submitted })}
                />
                {formState.errors.gradeLevels?.message && (
                  <p id="gradeLevels-error" className="mt-1.5 text-sm text-[rgb(var(--state-danger-fg))]">
                    {formState.errors.gradeLevels.message}
                  </p>
                )}
                <RuleIssues id="gradeLevels-rules" issues={gradeIssues} t={t} />
                <CurriculumPlacement bands={server.curriculum?.bands} subject={values.academicSubject} t={t} />
              </div>
              <InlineAlert variant="info" title={tp('fields.gradesNoteTitle')}>
                {tp('fields.gradesNoteBody')}
              </InlineAlert>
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
                <TextField
                  name="courseName"
                  label={tp('fields.name')}
                  placeholder={tp('fields.namePlaceholder')}
                  helperText={tp('fields.nameHelp')}
                  required
                />
                <div>
                  {mode === 'edit' ? (
                    <LockedValue label={tp('fields.code')} value={values.courseCode} reason={tp('fields.codeLocked')} />
                  ) : (
                    <TextField
                      name="courseCode"
                      label={tp('fields.code')}
                      helperText={codeIsCustom ? tp('fields.codeCustom') : tp('fields.codeSuggested')}
                      required
                    />
                  )}
                  {mode === 'create' && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-live="polite">
                      {server.code === 'taken' && (
                        <span className="font-medium text-[rgb(var(--state-danger-fg))]">
                          {codeTakenBy
                            ? tp('fields.codeTaken', { code: values.courseCode, name: codeTakenBy.courseName })
                            : tp('fields.codeTakenElsewhere', { code: values.courseCode })}
                        </span>
                      )}
                      {freeCode && (codeIsCustom || server.code === 'taken') && freeCode !== values.courseCode && (
                        <button
                          type="button"
                          onClick={() => resetField('courseCode', { defaultValue: freeCode })}
                          className="inline-flex items-center gap-1 rounded font-semibold text-[rgb(var(--area-academics-ink))] hover:underline"
                        >
                          <RotateCw className="h-3 w-3" aria-hidden="true" />
                          {server.code === 'taken' ? tp('fields.useFreeCode', { code: freeCode }) : tp('fields.suggestAgain')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              {duplicates.length > 0 && (
                <InlineAlert variant="warning" title={tp('fields.duplicateTitle')}>
                  <p>{tp('fields.duplicateBody', { codes: duplicates.map((d) => d.courseCode).join(', ') })}</p>
                  <p className="mt-1 flex flex-wrap gap-3">
                    {duplicates.map((d) => (
                      <a
                        key={d.courseId}
                        href={`/academics/curriculum/${d.courseId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold underline underline-offset-2"
                      >
                        {tp('fields.openCourse', { code: d.courseCode })}
                      </a>
                    ))}
                  </p>
                </InlineAlert>
              )}
            </FormStep>

            <FormStep
              number={3}
              accent="violet"
              title={tp('steps.type.title')}
              description={tp('steps.type.description')}
              state={stepState(STEP_FIELDS.type)}
              stateLabels={stateLabels}
            >
              <div>
                <p className="mb-2 text-sm font-medium text-[rgb(var(--text-primary))]">
                  {tp('fields.courseType')} <span className="text-[rgb(var(--state-danger-fg))]" aria-hidden="true">*</span>
                </p>
                <OptionCardGroup
                  id="courseType"
                  label={tp('fields.courseType')}
                  accent="violet"
                  value={values.courseType}
                  invalid={fieldHasError('courseType')}
                  describedBy={fieldHasError('courseType') ? 'courseType-error' : undefined}
                  options={courseTypesFor(COURSE_TYPE_OPTIONS, archetype, initialValues.courseType).map((o) => ({
                    value: o.value,
                    title: o.label,
                    hint: tp(`courseTypeHints.${o.value}`),
                  }))}
                  onChange={(next) =>
                    setValue('courseType', next as CourseType, { shouldDirty: true, shouldValidate: submitted })
                  }
                />
                {formState.errors.courseType?.message && (
                  <p id="courseType-error" className="mt-1.5 text-sm text-[rgb(var(--state-danger-fg))]">
                    {formState.errors.courseType.message}
                  </p>
                )}
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <TextField name="credits" type="number" label={tp('fields.credits')} helperText={tp(archetype === 'PABSON' ? 'fields.creditsHelpHours' : 'fields.creditsHelp')} required />
                <NativeSelectField
                  name="creditType"
                  label={tp('fields.creditType')}
                  helperText={tp('fields.creditTypeHelp')}
                  disabled={!values.courseType}
                  options={CREDIT_TYPE_OPTIONS.filter((o) => allowedCredit.includes(o.value)).map((o) => ({
                    value: o.value,
                    label: o.label,
                  }))}
                />
                <TextField name="periodsPerWeek" type="number" label={tp('fields.periods')} helperText={tp('fields.periodsHelp')} />
              </div>
              <RuleIssues issues={typeIssues} t={t} />
              <div className="max-w-xs">
                <NativeSelectField
                  name="typicalDuration"
                  label={tp('fields.duration')}
                  options={DURATION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                  required
                />
              </div>
            </FormStep>

            <FormStep
              number={4}
              accent="violet"
              title={tp('steps.extras.title')}
              description={tp('steps.extras.description')}
              optionalLabel={tp('optional')}
              state={stepState(STEP_FIELDS.extras, true)}
              stateLabels={stateLabels}
            >
              <TextareaField name="description" label={tp('fields.description')} placeholder={tp('fields.descriptionPlaceholder')} />
              <ObjectivesInput />
              <div className="max-w-xs">
                <TextField name="stateSubjectCode" label={tp('fields.stateCode')} helperText={tp('fields.stateCodeHelp')} />
              </div>
              <MaterialsList />
              {pickStandards && (
                <CourseStandardsPicker schoolId={schoolId} grades={values.gradeLevels ?? []} value={standardIds} onChange={setStandardIds} t={t} />
              )}
            </FormStep>
          </GuidedFormLayout>
        </form>
      </FormProvider>

      <ConfirmationDialog
        open={showDiscard}
        onClose={() => setShowDiscard(false)}
        onConfirm={() => {
          setShowDiscard(false)
          goBack()
        }}
        title={tp('discard.title')}
        description={tp('discard.description')}
        confirmText={tp('discard.confirm')}
        cancelText={tp('discard.keep')}
        variant="destructive"
      />
    </div>
  )
}
