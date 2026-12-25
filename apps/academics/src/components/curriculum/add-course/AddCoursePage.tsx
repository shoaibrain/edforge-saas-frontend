/**
 * Add a course (design `academics-curriculum-add-course`): name, code, subject
 * area, grades and periods a week. The course's type, credits and length are
 * saved as the usual ones and changed on the course's own page. Naming a
 * teacher for a grade makes that grade's classes with the course; a grade left
 * as "Choose later" makes none.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useResourcePermissions } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { useTenantContext } from '@edforge/forms'
import { useTranslation } from '@edforge/i18n'
import { getArchetypeDefaults, type AcademicSubjectDescriptor } from '@aibrains/shared-types'
import { CalendarDays, CircleCheck, Minus, PenLine, Plus, Users } from 'lucide-react'
import {
  Button,
  ChipMultiSelect,
  ErrorState,
  Field,
  GroupedList,
  InlineAlert,
  Input,
  JobChip,
  ListRow,
  LoadingState,
  NativeSelect,
  NoAccess,
  PageHead,
  PickerSheet,
  TaskCommit,
  TaskPage,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
} from '@edforge/ui'
import { useAllSchoolCourses, courseKeys } from '../../../hooks/useCourses'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useDefaultGradingPolicy } from '../../../hooks/useGrades'
import { useActiveSchoolId } from '../../../stores/app.store'
import { sectionKeys, useAllSchoolSections } from '../../../hooks/useSections'
import { ENDED_EMPLOYMENT, getStaffDisplayName, useAllSchoolStaff } from '../../../hooks/useStaff'
import { addCourse, newProgress, planClasses, type AddCourseInput, type PlannedClass } from './classes'
import { useAcademicsI18n } from '../../../lib/i18n'
import { publishTrail } from '../../../lib/classroom-title'
import { freeCourseCode, suggestCourseCode, defaultCreditType } from '../../../lib/course-rules'
import { courseRefusalText } from '../../../lib/course-rule-messages'
import { ACADEMIC_SUBJECT_OPTIONS, deriveSubjectAreaFromAcademicSubject, type CourseFormData } from '../../../schemas/course.form'
import { useCourseServerChecks } from '../course-page/useCourseServerChecks'

/** What the page saves for the questions it does not ask. */
const USUAL = { courseType: 'required', credits: 1, typicalDuration: 'year' } as const
const PERIODS_MAX = 20

export function AddCoursePage() {
  const { t } = useAcademicsI18n()
  const perms = useResourcePermissions('courses')
  const schoolId = useActiveSchoolId() || ''
  const year = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(year.data ?? undefined)
  const courses = useAllSchoolCourses(schoolId, {}, perms.create)
  const grades = useSchoolEnabledGradeOptions(perms.create ? schoolId || null : null)
  const makesClasses = useResourcePermissions('scheduling').create && perms.create
  const yearId = year.data?.yearId
  const sections = useAllSchoolSections(schoolId, makesClasses ? yearId : undefined)
  const staff = useAllSchoolStaff(schoolId, makesClasses)
  const sub = yearName && !courses.isLoading && !courses.isError ? t('curriculumModule.addCourse.sub', { year: yearName, count: courses.courses.length }) : undefined

  if (!perms.create) {
    return (
      <Shell>
        <NoAccess title={t('curriculumModule.addCourse.deny.what')} who={t('curriculumModule.addCourse.deny.who')} />
      </Shell>
    )
  }
  if (courses.isError) {
    return (
      <Shell>
        <ErrorState title={t('curriculumModule.addCourse.loadError')} description={t('common:states.error.body')} onRetry={courses.retry} />
      </Shell>
    )
  }
  if (courses.isLoading || grades.isLoading || year.isLoading || (makesClasses && (sections.isLoading || staff.isLoading))) {
    return (
      <Shell>
        <LoadingState label={t('curriculumModule.addCourse.loading')} size="page" />
      </Shell>
    )
  }
  const teachers: Teachers | undefined =
    makesClasses && yearId
      ? {
          sections: sections.sections,
          failed: sections.isError || staff.isError,
          retry: () => {
            sections.retry()
            void staff.refetch()
          },
          options: (staff.data ?? [])
            .filter((s) => !s.employmentStatus || !ENDED_EMPLOYMENT.has(s.employmentStatus))
            .map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) })),
        }
      : undefined
  return <Form schoolId={schoolId} yearId={yearId} sub={sub} courses={courses.courses} gradeOptions={grades.options} teachers={teachers} />
}

/** Whether the shell, not the page, names the task and carries its way out. */
function useInHand() {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return { phone, inHand: phone || touch }
}

function Shell({ children, sub, footer }: { children: ReactNode; sub?: string; footer?: ReactNode }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const { inHand } = useInHand()
  const title = t('curriculumModule.addCourse.title')
  const back = () => void navigate({ to: '/curriculum', search: { tab: 'courses' } })
  useDockPlace({ shape: 'task', kind: 'Course' })
  useTaskFrame({ title, onCancel: back })
  // On a desktop the way back is the trail, as drawn; where the shell carries the task it has its own.
  const { t: tNav } = useTranslation('nav')
  const academics = tNav('academics')
  const curriculum = t('curriculumModule.addCourse.back')
  useEffect(() => {
    if (inHand) return
    return publishTrail('/curriculum/create', [{ label: academics, path: '/academics' }, { label: curriculum, path: '/academics/curriculum' }, { label: title }])
  }, [inHand, academics, curriculum, title])
  return (
    <TaskPage>
      <div className="max-w-160">
        {inHand ? (
          sub && <p className="mt-0 mb-4 text-phone-subhead text-text-secondary">{sub}</p>
        ) : (
          <PageHead title={title} sub={sub} />
        )}
        {children}
      </div>
      {footer}
    </TaskPage>
  )
}

interface Teachers {
  sections: ReturnType<typeof useAllSchoolSections>['sections']
  options: { value: string; label: string }[]
  failed: boolean
  retry: () => void
}

interface FormProps {
  schoolId: string
  yearId?: string
  teachers?: Teachers
  sub?: string
  courses: ReturnType<typeof useAllSchoolCourses>['courses']
  gradeOptions: ReturnType<typeof useSchoolEnabledGradeOptions>['options']
}

function Form({ schoolId, yearId, sub, courses, gradeOptions, teachers }: FormProps) {
  const { t, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const { phone, inHand } = useInHand()
  const queryClient = useQueryClient()
  const archetype = useTenantContext().archetype ?? undefined
  const [name, setName] = useState('')
  const [typedCode, setTypedCode] = useState<string>()
  const [subject, setSubject] = useState<AcademicSubjectDescriptor>()
  const [grades, setGrades] = useState<string[]>([])
  const [periods, setPeriods] = useState<number>()
  const [savedAt, setSavedAt] = useState<number>()
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [choosing, setChoosing] = useState<string>()
  const grading = useDefaultGradingPolicy(schoolId, !!teachers)
  const progress = useRef(newProgress())
  const save = useMutation({
    mutationFn: (input: AddCourseInput) => addCourse(input, progress.current),
    onSuccess: () => setSavedAt(Date.now()),
    onSettled: () => {
      if (!progress.current.courseId) return
      void queryClient.invalidateQueries({ queryKey: courseKeys.lists() })
      void queryClient.invalidateQueries({ queryKey: sectionKeys.all })
    },
  })

  const curriculumRef = useMemo(() => {
    if (!archetype) return undefined
    try {
      return getArchetypeDefaults(archetype).primaryCurriculumRef as CourseFormData['curriculumRef']
    } catch {
      return undefined
    }
  }, [archetype])
  const taken = useMemo(() => courses.map((c) => c.courseCode), [courses])
  const suggested = freeCourseCode(suggestCourseCode({ academicSubject: subject, gradeLevels: grades, curriculumRef }), taken)
  const creditType = defaultCreditType(USUAL.courseType)
  const code = (typedCode ?? suggested ?? '').trim().toUpperCase()
  const server = useCourseServerChecks({
    mode: 'create',
    schoolId,
    values: { courseName: name, courseCode: code, academicSubject: subject, gradeLevels: grades, courseType: USUAL.courseType, credits: USUAL.credits, creditType },
  })

  const owner = courses.find((c) => c.courseCode.toUpperCase() === code)
  const codeTaken = !!owner || server.code === 'taken'
  const free = server.codeSuggestion ?? suggested
  const codeError = codeTaken
    ? [
        owner ? t('curriculumModule.addCourse.code.owned', { code, name: owner.courseName }) : t('curriculumModule.addCourse.code.taken', { code }),
        free && free !== code ? t('curriculumModule.addCourse.code.try', { code: free }) : '',
      ].filter(Boolean).join(' ')
    : undefined
  const ready = !!name.trim() && !!code && !!subject && grades.length > 0 && !codeTaken && online

  const chosen = gradeOptions.filter((o) => grades.includes(o.value))
  // English without the serial comma, as drawn: "10 A, 10 B and 10 C".
  const conjunction = new Intl.ListFormat(i18n.language === 'en' ? 'en-GB' : i18n.language, { type: 'conjunction' })
  const list = conjunction.format(chosen.map((o) => o.label))
  const planned: PlannedClass[] = teachers && !teachers.failed
    ? planClasses(teachers.sections, chosen.map((o) => o.value)).map((c) => ({ ...c, teacherId: picked[c.grade] }))
    : []
  const toMake = planned.filter((c) => c.teacherId)
  const makes = toMake.length
    ? t('curriculumModule.addCourse.teachers.makes', { count: toMake.length, classes: conjunction.format(toMake.map((c) => c.label)) })
    : undefined
  // "Grades 9 and 10", as drawn, where every chosen grade is a numbered one.
  const numbers = chosen.map((o) => /^Grade (\d+)$/.exec(o.label)?.[1])
  const gradeWords = numbers.length > 1 && numbers.every(Boolean) ? t('curriculumModule.addCourse.gradeList', { numbers: conjunction.format(numbers as string[]) }) : list
  const scale = grading.policy && grading.scheme === 'letter_gpa' ? [...grading.policy.letterGrades].sort((a, b) => b.minPercentage - a.minPercentage) : []
  const graded = scale.length > 1 ? t('curriculumModule.addCourse.teachers.graded', { best: scale[0].letter, worst: scale[scale.length - 1].letter }) : undefined
  const area = subject && deriveSubjectAreaFromAcademicSubject(subject)
  const inArea = area ? courses.filter((c) => c.subjectArea === area) : []
  const neighbour = inArea.find((c) => c.gradeLevels.some((g) => grades.includes(g))) ?? inArea[0]
  const choosingLabel = chosen.find((o) => o.value === choosing)?.label
  const summary = [name.trim(), gradeWords, periods ? t('curriculumModule.addCourse.periods.count', { count: periods }) : ''].filter(Boolean).join(' · ')

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    save.reset()
  }
  const submit = () => {
    if (!ready || save.isPending) return
    save.mutate({ academicYearId: yearId, classes: planned, course: {
      schoolId,
      courseName: name.trim(),
      courseCode: code,
      academicSubject: subject,
      subjectArea: area,
      gradeLevels: grades,
      ...USUAL,
      creditType,
      ...(curriculumRef && { curriculumRef }),
      ...(periods && { periodsPerWeek: periods }),
    } as AddCourseInput['course'] })
  }
  const cancel = () => void navigate({ to: '/curriculum', search: { tab: 'courses' } })

  const unnamed = chosen.filter((o) => !picked[o.value]).length
  if (savedAt) {
    return <Done sub={sub} name={name.trim()} grades={gradeWords} periods={periods} savedAt={savedAt} inHand={inHand} classes={conjunction.format(toMake.map((c) => c.label))} unnamed={unnamed} />
  }
  // The course is in and something after it isn't: its fields are no longer this page's to change.
  if (save.isError && progress.current.courseId) {
    const missing = (save.variables?.classes ?? []).filter((c) => c.teacherId && !progress.current.made.has(c.sectionNumber))
    const text = missing.length
      ? t('curriculumModule.addCourse.partial.classes', { name: name.trim(), classes: conjunction.format(missing.map((c) => c.label)) })
      : t('curriculumModule.addCourse.partial.offerings', { name: name.trim() })
    const again = () => save.mutate(save.variables!)
    return (
      <Shell
        sub={sub}
        footer={inHand ? <TaskCommit busy={save.isPending ? t('common:hig.saving') : undefined} wayOut={{ label: t('curriculumModule.addCourse.done.back'), onPress: cancel }} commit={{ label: t('common:tryAgain'), onPress: again, enabled: online }} /> : null}
      >
        <div className="flex flex-col gap-5">
          <InlineAlert variant="danger">{text}</InlineAlert>
          {!inHand && (
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={cancel}>{t('curriculumModule.addCourse.done.back')}</Button>
              <Button disabled={!online} onClick={again}>{t('common:tryAgain')}</Button>
            </div>
          )}
        </div>
      </Shell>
    )
  }

  // A lost answer doesn't claim nothing was saved.
  const status = save.isError ? readApiError(save.error).status : undefined
  const failure = !save.isError
    ? undefined
    : (courseRefusalText(save.error, t) ?? (status !== undefined && status < 500 ? t('curriculumModule.addCourse.error.refused') : t('curriculumModule.addCourse.error.unknown')))
  const blocked = codeTaken ? t('curriculumModule.addCourse.code.other') : undefined
  const commit = t('curriculumModule.addCourse.commit')

  return (
    <Shell
      sub={sub}
      footer={
        inHand ? (
          <TaskCommit
            outcome={!ready ? undefined : phone ? makes : summary}
            blocked={blocked}
            failed={failure}
            busy={save.isPending ? t('common:hig.saving') : undefined}
            wayOut={{ label: t('common:cancel'), onPress: cancel }}
            commit={{ label: commit, onPress: submit, enabled: ready }}
          />
        ) : null
      }
    >
      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {!online && <InlineAlert variant="neutral">{t('curriculumModule.addCourse.offline')}</InlineAlert>}
        <div className="grid grid-cols-[2fr_1fr] gap-4 phone:grid-cols-1">
          <Field label={t('curriculumModule.addCourse.name')} optionalText={null}>
            <Input value={name} autoComplete="off" onChange={(e) => edit(setName)(e.target.value)} />
          </Field>
          <Field label={t('curriculumModule.addCourse.code.label')} optionalText={null} helperText={t('curriculumModule.addCourse.code.hint')} error={codeError}>
            <Input value={typedCode ?? suggested ?? ''} maxLength={20} autoCapitalize="characters" autoComplete="off" onChange={(e) => edit(setTypedCode)(e.target.value)} />
          </Field>
        </div>
        <NativeSelect
          label={t('curriculumModule.addCourse.subject')}
          optionalText={null}
          options={ACADEMIC_SUBJECT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={subject ?? null}
          placeholder={t('curriculumModule.addCourse.choose')}
          helperText={neighbour && t('curriculumModule.addCourse.subjectNear', { course: neighbour.courseName })}
          onChange={(v) => edit(setSubject)((v || undefined) as AcademicSubjectDescriptor | undefined)}
        />
        <div>
          <p id="add-course-grades" className="ef-fld-label m-0 mb-2">
            {t('curriculumModule.addCourse.grades')}
          </p>
          <ChipMultiSelect
            id="add-course-grade-chips"
            label={t('curriculumModule.addCourse.grades')}
            options={gradeOptions.map((o) => ({ value: o.value, label: o.label }))}
            value={grades}
            onChange={edit(setGrades)}
            filled
            className="gap-2 phone:grid phone:grid-cols-5 phone:gap-1.5 phone:[&_button]:w-full phone:[&_button]:px-0.5"
          />
          {planned.length > 0 && (
            <p className="m-0 mt-2 text-sm text-text-secondary">
              {t('curriculumModule.addCourse.teachers.inGrades', { count: planned.length, classes: conjunction.format(planned.map((c) => c.label)) })}
            </p>
          )}
        </div>
        <div>
          <p id="add-course-periods" className="ef-fld-label m-0 mb-2">
            {t('curriculumModule.addCourse.periods.label')}
          </p>
          <div role="group" aria-labelledby="add-course-periods" className="inline-flex items-center gap-2">
            <Button type="button" variant="gray" className="min-h-11 min-w-11" aria-label={t('curriculumModule.addCourse.periods.fewer')} disabled={!periods} onClick={() => edit(setPeriods)(periods! > 1 ? periods! - 1 : undefined)}>
              <Minus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <output aria-live="polite" className="min-w-8 text-center text-phone-body font-semibold tabular-nums text-text-primary">
              {periods ?? '–'}
            </output>
            <Button type="button" variant="gray" className="min-h-11 min-w-11" aria-label={t('curriculumModule.addCourse.periods.more')} disabled={periods === PERIODS_MAX} onClick={() => edit(setPeriods)((periods ?? 0) + 1)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
        {teachers && chosen.length > 0 && (
          <section aria-labelledby="add-course-teachers">
            <h2 id="add-course-teachers" className="m-0 mb-2 px-1 text-phone-subhead font-semibold text-text-primary">
              {t('curriculumModule.addCourse.teachers.title')}
            </h2>
            {teachers.failed ? (
              <InlineAlert variant="neutral">
                {t('curriculumModule.addCourse.teachers.loadError')}{' '}
                <Button type="button" variant="plain" onClick={teachers.retry}>{t('common:tryAgain')}</Button>
              </InlineAlert>
            ) : (
              <GroupedList footer={<span aria-live="polite">{makes ?? graded}</span>}>
                {chosen.map((grade) => {
                  const here = planned.filter((c) => c.grade === grade.value)
                  const teacher = teachers.options.find((o) => o.value === picked[grade.value])
                  const nearest = teachers.sections.find(
                    (s) => s.gradeLevel === grade.value && s.primaryTeacherName && area && courses.find((c) => c.courseId === s.courseId)?.subjectArea === area,
                  )
                  return (
                    <ListRow
                      key={grade.value}
                      icon={Users}
                      title={<RowTitle>{grade.label}</RowTitle>}
                      subtitle={
                        <span className="block whitespace-normal text-phone-footnote text-text-secondary">
                          {teacher
                            ? t('curriculumModule.addCourse.teachers.takes', { count: here.length, teacher: teacher.label, classes: conjunction.format(here.map((c) => c.label)) })
                            : nearest
                              ? t('curriculumModule.addCourse.teachers.laterNear', { teacher: nearest.primaryTeacherName, grade: grade.label, course: nearest.courseName })
                              : t('curriculumModule.addCourse.teachers.later')}
                        </span>
                      }
                      control={
                        <JobChip icon={<PenLine aria-hidden="true" />} label={t('curriculumModule.addCourse.teachers.for', { grade: grade.label })} onSelect={() => setChoosing(grade.value)}>
                          {t('curriculumModule.addCourse.choose')}
                        </JobChip>
                      }
                    />
                  )
                })}
              </GroupedList>
            )}
          </section>
        )}
        {!inHand && (
          <div className="mt-1 flex items-center gap-3 border-t border-[rgb(var(--separator))] pt-4">
            <span role={failure ? 'alert' : undefined} className={`min-w-0 flex-1 text-sm ${failure || blocked ? 'text-[rgb(var(--state-danger-fg))]' : 'text-text-secondary'}`}>
              {failure ?? blocked ?? (ready ? summary : null)}
            </span>
            <Button type="submit" variant="filled" disabled={!ready || save.isPending} aria-busy={save.isPending || undefined}>
              {save.isPending ? (
                t('common:hig.saving')
              ) : failure ? (
                t('common:tryAgain')
              ) : (
                <>
                  <Plus className="h-4.5 w-4.5" aria-hidden="true" />
                  {commit}
                </>
              )}
            </Button>
          </div>
        )}
      </form>
      {teachers && (
        <PickerSheet
          open={!!choosingLabel}
          onClose={() => setChoosing(undefined)}
          title={t('curriculumModule.addCourse.teachers.for', { grade: choosingLabel ?? '' })}
          options={picked[choosing ?? ''] ? [{ value: '', label: t('curriculumModule.addCourse.teachers.later') }, ...teachers.options] : teachers.options}
          value={picked[choosing ?? ''] || null}
          onSelect={(v) => choosing && edit(setPicked)({ ...picked, [choosing]: v })}
        />
      )}
    </Shell>
  )
}

function RowTitle({ children }: { children: ReactNode }) {
  return <span className="text-phone-subhead font-semibold">{children}</span>
}

function Done({ sub, name, grades, periods, savedAt, inHand, classes, unnamed }: { sub?: string; name: string; grades: string; periods?: number; savedAt: number; inHand: boolean; classes: string; unnamed: number }) {
  const { t, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const time = new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone: getSchoolContext().resolvedSettings?.timezone }).format(savedAt)
  const back = () => void navigate({ to: '/curriculum', search: { tab: 'courses' } })
  const backLabel = t('curriculumModule.addCourse.done.back')
  return (
    <Shell sub={sub} footer={inHand ? <TaskCommit finished commit={{ label: backLabel, onPress: back }} /> : null}>
      <div className="flex flex-col gap-5">
        <InlineAlert variant="neutral" icon={<CircleCheck className="h-4 w-4" aria-hidden="true" />}>
          {t('curriculumModule.addCourse.done.added', { name, grades })}
          {classes && ` ${t('curriculumModule.addCourse.done.classes', { classes })}`}
        </InlineAlert>
        <section aria-labelledby="add-course-next">
          <h2 id="add-course-next" className="m-0 mb-2 px-1 text-phone-subhead font-semibold text-text-primary">
            {t('curriculumModule.addCourse.done.next')}
          </h2>
          <GroupedList>
            <ListRow
              icon={CalendarDays}
              title={<RowTitle>{periods ? t('curriculumModule.addCourse.done.find', { count: periods }) : t('curriculumModule.addCourse.done.findAny')}</RowTitle>}
              subtitle={<span className="block whitespace-normal text-phone-footnote text-text-secondary">{t('curriculumModule.addCourse.done.findSub')}</span>}
              control={
                <JobChip icon={<CalendarDays aria-hidden="true" />} onSelect={() => navigateApp('/timetable')}>
                  {t('curriculumModule.addCourse.done.timetable')}
                </JobChip>
              }
            />
            {unnamed > 0 && (
              <ListRow
                icon={Users}
                title={<RowTitle>{t('curriculumModule.addCourse.done.noTeacher')}</RowTitle>}
                subtitle={<span className="block whitespace-normal text-phone-footnote text-text-secondary">{t('curriculumModule.addCourse.done.noTeacherSub', { name })}</span>}
              />
            )}
          </GroupedList>
        </section>
        {!inHand && (
          <div className="mt-2 flex items-center gap-3 border-t border-[rgb(var(--separator))] pt-4">
            <span className="min-w-0 flex-1 text-sm text-text-secondary">{t('curriculumModule.addCourse.done.savedAt', { time })}</span>
            <Button onClick={back}>{backLabel}</Button>
          </div>
        )}
      </div>
    </Shell>
  )
}
