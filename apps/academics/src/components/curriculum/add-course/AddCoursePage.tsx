/**
 * Add a course (design `academics-curriculum-add-course`): name, code, subject
 * area, grades and periods a week. The course's type, credits and length are
 * saved as the usual ones, said on the page, and changed on the course's own
 * page. Teachers are chosen later, when a class takes the course.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useResourcePermissions } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { useTenantContext } from '@edforge/forms'
import { getArchetypeDefaults, type AcademicSubjectDescriptor } from '@aibrains/shared-types'
import { CalendarDays, CircleCheck, Minus, Plus, Users } from 'lucide-react'
import {
  Button,
  ChipMultiSelect,
  ErrorState,
  Field,
  InlineAlert,
  Input,
  LoadingState,
  NativeSelect,
  NoAccess,
  PageHead,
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
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { freeCourseCode, suggestCourseCode, defaultCreditType } from '../../../lib/course-rules'
import { courseRefusalText } from '../../../lib/course-rule-messages'
import { createCourse } from '../../../services/academics.service'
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
  if (courses.isLoading || grades.isLoading) {
    return (
      <Shell>
        <LoadingState label={t('curriculumModule.addCourse.loading')} size="page" />
      </Shell>
    )
  }
  return <Form schoolId={schoolId} sub={sub} courses={courses.courses} gradeOptions={grades.options} />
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
  return (
    <TaskPage>
      <div className="max-w-160">
        {inHand ? (
          sub && <p className="mt-0 mb-4 text-phone-subhead text-text-secondary">{sub}</p>
        ) : (
          <PageHead back={{ label: t('curriculumModule.addCourse.back'), onPress: back }} title={title} sub={sub} />
        )}
        {children}
      </div>
      {footer}
    </TaskPage>
  )
}

interface FormProps {
  schoolId: string
  sub?: string
  courses: ReturnType<typeof useAllSchoolCourses>['courses']
  gradeOptions: ReturnType<typeof useSchoolEnabledGradeOptions>['options']
}

function Form({ schoolId, sub, courses, gradeOptions }: FormProps) {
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
  const save = useMutation({
    mutationFn: createCourse,
    onSuccess: () => {
      setSavedAt(Date.now())
      void queryClient.invalidateQueries({ queryKey: courseKeys.lists() })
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

  const gradeNames = gradeOptions.filter((o) => grades.includes(o.value)).map((o) => o.label)
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(gradeNames)
  const summary = [name.trim(), list, periods ? t('curriculumModule.addCourse.periods.count', { count: periods }) : ''].filter(Boolean).join(' · ')

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    save.reset()
  }
  const submit = () => {
    if (!ready || save.isPending) return
    save.mutate({
      schoolId,
      courseName: name.trim(),
      courseCode: code,
      academicSubject: subject,
      subjectArea: deriveSubjectAreaFromAcademicSubject(subject),
      gradeLevels: grades,
      ...USUAL,
      creditType,
      ...(curriculumRef && { curriculumRef }),
      ...(periods && { periodsPerWeek: periods }),
    } as Parameters<typeof createCourse>[0])
  }
  const cancel = () => void navigate({ to: '/curriculum', search: { tab: 'courses' } })

  if (savedAt) return <Done sub={sub} name={name.trim()} grades={list} periods={periods} savedAt={savedAt} inHand={inHand} />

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
            outcome={phone || !ready ? undefined : summary}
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
          onChange={(v) => edit(setSubject)((v || undefined) as AcademicSubjectDescriptor | undefined)}
        />
        <div>
          <p id="add-course-grades" className="m-0 mb-2 text-sm font-medium text-text-primary">
            {t('curriculumModule.addCourse.grades')}
          </p>
          <ChipMultiSelect
            id="add-course-grade-chips"
            label={t('curriculumModule.addCourse.grades')}
            options={gradeOptions.map((o) => ({ value: o.value, label: o.label }))}
            value={grades}
            onChange={edit(setGrades)}
          />
        </div>
        <div>
          <p id="add-course-periods" className="m-0 mb-2 text-sm font-medium text-text-primary">
            {t('curriculumModule.addCourse.periods.label')}
          </p>
          <div role="group" aria-labelledby="add-course-periods" className="inline-flex items-center gap-2">
            <Button type="button" variant="secondary" className="min-h-11 min-w-11" aria-label={t('curriculumModule.addCourse.periods.fewer')} disabled={!periods} onClick={() => edit(setPeriods)(periods! > 1 ? periods! - 1 : undefined)}>
              <Minus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <output aria-live="polite" className="min-w-8 text-center text-phone-body font-semibold tabular-nums text-text-primary">
              {periods ?? '–'}
            </output>
            <Button type="button" variant="secondary" className="min-h-11 min-w-11" aria-label={t('curriculumModule.addCourse.periods.more')} disabled={periods === PERIODS_MAX} onClick={() => edit(setPeriods)((periods ?? 0) + 1)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
        <p className="m-0 text-sm text-text-secondary">{t('curriculumModule.addCourse.usual')}</p>
        {!inHand && (
          <div className="mt-1 flex items-center gap-3 border-t border-[rgb(var(--separator))] pt-4">
            <span role={failure ? 'alert' : undefined} className={`min-w-0 flex-1 text-sm ${failure || blocked ? 'text-[rgb(var(--state-danger-fg))]' : 'text-text-secondary'}`}>
              {failure ?? blocked ?? (ready ? summary : null)}
            </span>
            <Button type="submit" disabled={!ready || save.isPending} aria-busy={save.isPending || undefined}>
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
    </Shell>
  )
}

function Done({ sub, name, grades, periods, savedAt, inHand }: { sub?: string; name: string; grades: string; periods?: number; savedAt: number; inHand: boolean }) {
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
        </InlineAlert>
        <section aria-labelledby="add-course-next">
          <h2 id="add-course-next" className="m-0 mb-2 px-1 font-display text-base font-[650] text-text-primary">
            {t('curriculumModule.addCourse.done.next')}
          </h2>
          <ul className="m-0 list-none divide-y divide-[rgb(var(--separator))] rounded-xl bg-[rgb(var(--background-secondary))] p-0">
            <li className="flex items-center gap-3 px-4 py-3 phone:flex-wrap">
              <CalendarDays className="h-5 w-5 flex-none text-text-secondary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-phone-body font-medium text-text-primary">
                  {periods ? t('curriculumModule.addCourse.done.find', { count: periods }) : t('curriculumModule.addCourse.done.findAny')}
                </p>
                <p className="m-0 text-sm text-text-secondary">{t('curriculumModule.addCourse.done.findSub')}</p>
              </div>
              <Button variant="plain" onClick={() => navigateApp('/timetable')}>
                {t('curriculumModule.addCourse.done.timetable')}
              </Button>
            </li>
            <li className="flex items-center gap-3 px-4 py-3">
              <Users className="h-5 w-5 flex-none text-text-secondary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-phone-body font-medium text-text-primary">{t('curriculumModule.addCourse.done.noTeacher')}</p>
                <p className="m-0 text-sm text-text-secondary">{t('curriculumModule.addCourse.done.noTeacherSub', { name })}</p>
              </div>
            </li>
          </ul>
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
