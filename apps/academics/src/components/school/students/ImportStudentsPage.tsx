/**
 * Import students (/students/import): Bring a list → Match its columns →
 * Check (questions answered once, then the rows to fix) → Add, as a
 * background job. Nothing is saved before Add; the server's dry run checks
 * every row exactly as the job will. Matching and checking are a task screen
 * (`?step=`), so the shell draws its task bar on a phone and a tablet.
 */
import { useCallback, useEffect, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, Upload } from 'lucide-react'
import {
  AddOutcome,
  Button,
  ImportCommitNote,
  ImportNumberFormat,
  ImportStepFrame,
  StickySaveBar,
  useIsPhone,
  useOnlineStatus,
  useShellTaskBarShown,
  useTaskFrame,
  type ImportStepId,
} from '@edforge/ui'
import { useTenantContext } from '@edforge/forms'
import { useResourcePermissions } from '@edforge/abac'
import { navigateApp } from '@edforge/config/school-context-channel'
import type { PhoneChromeAction } from '@edforge/config/phone-chrome'
import { useSchoolToday } from '@edforge/date-utils'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { AcademicsPage } from '../../common/AcademicsPage'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { downloadCsv } from '../../../lib/school/classrooms'
import { classSections } from '../../../lib/school/students-list'
import { IMPORT_FIELDS, TEMPLATE_FIELDS, missingRequired, templateCsv, type ImportClass, type ImportField } from '../../../lib/school/import'
import { useCurrentAcademicYear, useSchoolProfile } from '../../../hooks/useSchool'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { gradeName } from '../curriculum/labels'
import { StudentsNoAccess } from './StudentsStates'
import { BringStage, CheckStage, MatchStage } from './import/ImportStages'
import { useAddView } from './import/useAddView'
import type { ImportWords } from './import/words'
import { useImportFlow } from './import/useImportFlow'

const k = (key: string) => `school.students.import.${key}`

const STEP: Record<string, ImportStepId> = { bring: 'bring', tabs: 'bring', waiting: 'bring', wrong: 'bring', match: 'match', check: 'check', add: 'add' }

/** Names the task to the shell's task bar while it shows. */
function TaskChrome({ title, onCancel, done }: { title: string; onCancel: () => void; done?: PhoneChromeAction }) {
  useTaskFrame({ title, onCancel, done })
  return null
}

export function ImportStudentsPage() {
  const { t, locale, formatNumber, formatDate } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { step?: string }
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('students')
  const archetype = useTenantContext().archetype ?? null
  const { data: profile } = useSchoolProfile(schoolId)
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? null
  const gradeOptions = useSchoolEnabledGradeOptions(schoolId)
  const sections = useAllSchoolSections(schoolId, yearId ?? undefined)
  const online = useOnlineStatus()
  const today = useSchoolToday()
  const phone = useIsPhone()
  const taskBar = useShellTaskBarShown()

  const grades = useMemo<string[]>(() => gradeOptions.options.map((o) => String(o.value)), [gradeOptions.options])
  const classes = useMemo<ImportClass[]>(() => {
    const order = new Map(grades.map((g, i) => [g, i]))
    const byId = classSections(sections.sections)
    return sections.sections
      .flatMap((s) => {
        const c = byId.get(s.sectionId)
        return c?.grade ? [{ sectionId: s.sectionId, grade: c.grade, sectionName: s.sectionName ?? '', letter: c.letter }] : []
      })
      .sort((a, b) => (order.get(a.grade) ?? 999) - (order.get(b.grade) ?? 999) || a.letter.localeCompare(b.letter))
  }, [sections.sections, grades])
  const fieldLabels = useMemo(() => Object.fromEntries(IMPORT_FIELDS.map((f) => [f, t(k(`field.${f}`))])) as Record<ImportField, string>, [t])

  const words = useMemo<ImportWords>(() => {
    const perGrade = new Map<string, number>()
    for (const c of classes) perGrade.set(c.grade, (perGrade.get(c.grade) ?? 0) + 1)
    const gradeLabel = (g: string) => gradeName(g, t)
    const short = (g: string) => (/^\d+$/.test(g) ? formatNumber(Number(g)) : gradeLabel(g))
    const listFormat = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' })
    return {
      t,
      n: formatNumber,
      list: (items) => listFormat.format(items),
      classLabel: (grade, letter) => (letter && (perGrade.get(grade) ?? 0) > 1 ? t('phoneLists.classes.section', { grade: short(grade), letter }) : gradeLabel(grade)),
      gradeLabel,
      fieldLabels,
      classes,
      language: locale,
      adDate: (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' }),
    }
  }, [classes, fieldLabels, formatDate, formatNumber, locale, t])

  const flow = useImportFlow({
    schoolId,
    yearId,
    grades,
    classes,
    today,
    fieldLabels,
    registerOn: archetype === 'PABSON' && !!profile?.emisSchoolCode,
    online,
    enabled: perms.create,
  })

  const toStudents = useCallback(() => navigate({ to: '/students' } as never), [navigate])
  const addView = useAddView(flow, words, toStudents)
  const stage = flow.stage
  const task = stage === 'match' || stage === 'check'

  useEffect(() => {
    const step = task ? stage : undefined
    if (search.step !== step) void navigate({ to: '/students/import', search: step ? { step } : {}, replace: true } as never)
  }, [task, stage, search.step, navigate])

  const title = t('school.students.importStudents')
  const back = { label: t(k('back')), onPress: toStudents }

  const templateClasses = classes.map((c) => words.classLabel(c.grade, c.letter))
  const downloadTemplate = () => {
    const headers = TEMPLATE_FIELDS.map((f) => fieldLabels[f])
    downloadCsv(templateCsv(headers, TEMPLATE_FIELDS.indexOf('gradeLevel'), templateClasses), t(k('bring.templateFile')))
  }

  if (!perms.create) {
    return (
      <AcademicsPage kind="pushed" title={title} back={back}>
        <StudentsNoAccess
          title={t(k('deny.title'))}
          body={t(k('deny.body'))}
          action={
            <Button variant="ghost" className="mt-2" onClick={() => navigateApp('/home')}>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              {t(k('deny.back'))}
            </Button>
          }
        />
      </AcademicsPage>
    )
  }

  const loading = year.isLoading || gradeOptions.isLoading || (!!yearId && sections.isLoading)
  const failed = year.isError || sections.isError

  const register = flow.register
  const ready = register ? (register.preview?.succeeded ?? 0) : (flow.counts?.ready ?? 0)
  const leftOut = register
    ? register.parsed.rows.length - flow.registerRows.length + (register.preview?.failed ?? 0)
    : flow.counts
      ? Math.max(0, flow.rows.length - flow.counts.ready - flow.counts.alreadyHere)
      : 0
  const action =
    stage === 'match'
      ? { label: t(k('match.check')), short: t(k('match.checkShort')), onPress: flow.goCheck, enabled: !!flow.matches && missingRequired(flow.matches).length === 0, icon: undefined }
      : stage === 'check'
        ? { label: t(k('check.add'), { count: ready, n: formatNumber(ready) }), short: t(k('check.addShort'), { n: formatNumber(ready) }), onPress: () => void flow.add(), enabled: ready > 0 && online && !flow.starting && !flow.checking, icon: Upload }
        : null
  const note =
    stage === 'check' ? (
      <ImportCommitNote leftOut={leftOut} />
    ) : stage === 'match' && !taskBar ? (
      <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t(k('match.next'))}</p>
    ) : null

  const current = stage === 'add' && addView?.finished ? null : STEP[stage]
  const body = (
    <ImportNumberFormat format={formatNumber}>
      <ImportStepFrame
        current={current}
        aside={addView?.outcome && !phone ? <AddOutcome title={addView.outcome.title} groups={addView.outcome.groups} /> : undefined}
        footer={task && !(taskBar && !phone) ? note : undefined}
      >
        {stage === 'match' ? <MatchStage flow={flow} w={words} /> : stage === 'check' ? <CheckStage flow={flow} w={words} /> : stage === 'add' ? addView?.body : <BringStage flow={flow} w={words} templateClasses={templateClasses.length} onTemplate={downloadTemplate} />}
      </ImportStepFrame>
    </ImportNumberFormat>
  )

  if (task && taskBar && action) {
    return (
      <div className="flex min-h-full flex-col bg-[rgb(var(--background-primary))]">
        <div className="mx-auto flex w-full max-w-[var(--content-max)] flex-col px-4 pt-3 pb-8 md:px-6">
        <TaskChrome title={title} onCancel={toStudents} done={phone ? { label: action.short, onPress: action.onPress, enabled: action.enabled } : undefined} />
        <h1 className="sr-only">{title}</h1>
        {body}
        {!phone && <StickySaveBar primary={{ label: action.label, onPress: action.onPress, disabled: !action.enabled, busy: flow.starting }} summary={note ?? undefined} />}
        </div>
      </div>
    )
  }

  return (
    <AcademicsPage
      kind="pushed"
      title={title}
      back={back}
      action={task && action ? { label: action.label, icon: action.icon, onPress: action.onPress, enabled: action.enabled } : undefined}
      state={failed ? 'error' : loading ? 'loading' : 'ready'}
      onRetry={() => {
        void year.refetch()
        sections.retry()
      }}
      errorTitle={t(k('loadFailed'))}
    >
      {body}
    </AcademicsPage>
  )
}

