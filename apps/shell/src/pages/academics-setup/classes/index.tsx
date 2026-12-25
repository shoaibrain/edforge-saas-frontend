/**
 * Grades and classes (`/academics/setup/classes`, SET-B4): the school's grades
 * by stage with their shift, classrooms and students this year, and what to
 * check. `?grade=<code>` opens the grade form (`new` adds a grade): a page on
 * tablet and desktop, a sheet on phones. People who may change neither grades
 * nor shifts read the page.
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { usePermission } from '@edforge/abac'
import { academicYearLabel, localDigits } from '@edforge/date-utils'
import { InlineAlert, useAccountBack, useBreakpoint } from '@edforge/ui'
import { v2FrameOn } from '@/config/nav-v2'
import { useActiveSchool, useSettings } from '@/lib/shell-context'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { useSetupBack } from '@/pages/settings/phone/shared'
import type { SetupStepState } from '@/components/scheduling/setup-steps'
import { useTranslation } from '@edforge/i18n'
import { useClassesData, type ClassesData } from './useClassesData'
import { useGradeDraft } from './useGradeDraft'
import { DeskClasses } from './DeskClasses'
import { PhoneClasses } from './PhoneClasses'
import { GradeForm } from './GradeForm'
import { GradeSheet } from './GradeSheet'
import { DrawnClassesPage } from './DrawnClasses'
import { NEW_GRADE, type ClassesSearch } from './search'
import { useClassesText } from './parts'

const ROUTE = '/academics/setup/classes'

function useBack() {
  const { t } = useTranslation('nav')
  return useSetupBack(t('module.academics'), '/academics/setup')
}

export default function ClassesPage() {
  const { k } = useClassesText()
  const back = useBack()
  const { activeSchoolId } = useActiveSchool()
  const access = useSchedulingAccess(activeSchoolId)
  const canEditGrades = usePermission('edit', 'gradelevels', activeSchoolId ?? undefined)
  const search = useSearch({ strict: false }) as ClassesSearch
  const message = !activeSchoolId
    ? k('noSchool')
    : !(access.canViewScheduling || access.canEditCalendar || canEditGrades)
      ? k('noAccess')
      : null
  if (message) {
    return (
      <SettingsFrame title={k('title')} width="narrow" back={back}>
        <InlineAlert variant="info">{message}</InlineAlert>
      </SettingsFrame>
    )
  }
  return <Classes key={activeSchoolId} schoolId={activeSchoolId!} grade={search.grade} manage={search.manage} canEditGrades={canEditGrades} canEditShift={access.canEditBell} canAddClassroom={access.canCreateBell} />
}

/** Every grade has a classroom and nothing to check: ready; otherwise to check. Unknown classrooms say nothing. */
function stepStateOf(data: ClassesData): SetupStepState | undefined {
  if (data.rows.length === 0) return data.isLoading ? undefined : 'todo'
  if (data.rows.some((r) => r.classrooms === null)) return undefined
  return data.checks.length === 0 ? 'done' : 'check'
}

function Classes({ schoolId, grade, manage, canEditGrades, canEditShift, canAddClassroom }: { schoolId: string; grade?: string; manage?: true; canEditGrades: boolean; canEditShift: boolean; canAddClassroom: boolean }) {
  const { k, n, language } = useClassesText()
  const navigate = useNavigate()
  const back = useBack()
  const layout = useBreakpoint()
  const phone = layout === 'phone'
  const { calendarSystem } = useSettings()
  const data = useClassesData(schoolId)
  const yearName = data.year ? localDigits(academicYearLabel(data.year, calendarSystem) || data.year.name, language) : ''
  const state = data.isLoading ? 'loading' : data.isError ? 'error' : 'ready'
  const canEdit = canEditGrades || canEditShift
  // With the v2 frame the address alone is the drawn settings page; `?manage` is this planner.
  const drawn = v2FrameOn() && !manage
  const go = (next?: string) => void navigate({ to: ROUTE, search: { ...(manage && { manage }), ...(next && { grade: next }) }, replace: !next } as never)
  const open = grade && state === 'ready' && canEdit && !data.shiftOptionsLoading ? (grade === NEW_GRADE ? (canEditGrades ? null : undefined) : data.rows.some((r) => r.code === grade) ? grade : undefined) : undefined
  const caption = [yearName ? k('yearCaption', { year: yearName }) : null, ...(phone ? [] : summaryParts(data, k, n))]
    .filter(Boolean)
    .join(' · ')

  const view = {
    data,
    state,
    caption,
    canOpen: canEdit,
    canAdd: canEditGrades && state === 'ready',
    canAddClassroom,
    canEditShift,
    stepState: stepStateOf(data),
    onOpen: (code: string) => go(code),
    onAdd: () => go(NEW_GRADE),
  } as const

  const settingsPage = <DrawnClassesPage data={data} canOpen={canEdit} canAdd={view.canAdd} />

  if (phone) {
    return (
      <>
        {drawn ? settingsPage : <PhoneClasses {...view} back={back} />}
        {open !== undefined && <Sheet data={data} schoolId={schoolId} code={open} yearName={yearName} canAddClassroom={canAddClassroom} onClose={() => go()} />}
      </>
    )
  }
  if (open !== undefined) return <Form data={data} schoolId={schoolId} code={open} yearName={yearName} canAddClassroom={canAddClassroom} onClose={() => go()} />
  if (drawn) return settingsPage
  return (
    <>
      {v2FrameOn() && <ToSettings />}
      <DeskClasses {...view} />
    </>
  )
}

/** The planner on a wide screen has no back of its own; a phone goes back from the dock. */
function ToSettings() {
  const { k } = useClassesText()
  const back = useAccountBack(useSetupBack(k('title'), ROUTE))
  return (
    <button type="button" className="ef-tlink ml-7 mt-4 self-start" onClick={back.onPress}>
      {back.label}
    </button>
  )
}

type Text = ReturnType<typeof useClassesText>

function summaryParts(data: ClassesData, k: Text['k'], n: Text['n']): string[] {
  if (data.rows.length === 0) return []
  const parts = [k('gradesCount', { count: data.rows.length, n: n(data.rows.length) })]
  if (data.totals) {
    parts.push(k('classesCount', { count: data.totals.classrooms, n: n(data.totals.classrooms) }))
    parts.push(k('studentsCount', { count: data.totals.students, n: n(data.totals.students) }))
  }
  return parts
}

function Form({ data, schoolId, code, yearName, canAddClassroom, onClose }: { data: ClassesData; schoolId: string; code: string | null; yearName: string; canAddClassroom: boolean; onClose: () => void }) {
  const draft = useGradeDraft(data, schoolId, code, onClose)
  return <GradeForm data={data} draft={draft} yearName={yearName} canAddClassroom={canAddClassroom} onCancel={onClose} />
}

function Sheet({ data, schoolId, code, yearName, canAddClassroom, onClose }: { data: ClassesData; schoolId: string; code: string | null; yearName: string; canAddClassroom: boolean; onClose: () => void }) {
  const draft = useGradeDraft(data, schoolId, code, onClose)
  return <GradeSheet data={data} draft={draft} yearName={yearName} canAddClassroom={canAddClassroom} onClose={onClose} />
}
