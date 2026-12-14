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
import { InlineAlert } from '@edforge/ui'
import { useActiveSchool, useSettings } from '@/lib/shell-context'
import { useShellLayout } from '@/hooks/useShellLayout'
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
  return <Classes key={activeSchoolId} schoolId={activeSchoolId!} grade={search.grade} canEditGrades={canEditGrades} canEditShift={access.canEditBell} canAddClassroom={access.canCreateBell} />
}

/** Every grade has a classroom and nothing to check: ready; otherwise to check. Unknown classrooms say nothing. */
function stepStateOf(data: ClassesData): SetupStepState | undefined {
  if (data.rows.length === 0) return data.isLoading ? undefined : 'todo'
  if (data.rows.some((r) => r.classrooms === null)) return undefined
  return data.checks.length === 0 ? 'done' : 'check'
}

function Classes({ schoolId, grade, canEditGrades, canEditShift, canAddClassroom }: { schoolId: string; grade?: string; canEditGrades: boolean; canEditShift: boolean; canAddClassroom: boolean }) {
  const { k, n, language } = useClassesText()
  const navigate = useNavigate()
  const back = useBack()
  const layout = useShellLayout()
  const phone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const { calendarSystem } = useSettings()
  const data = useClassesData(schoolId)
  const yearName = data.year ? localDigits(academicYearLabel(data.year, calendarSystem) || data.year.name, language) : ''
  const state = data.isLoading ? 'loading' : data.isError ? 'error' : 'ready'
  const canEdit = canEditGrades || canEditShift
  const go = (next?: string) => void navigate({ to: ROUTE, search: next ? { grade: next } : {}, replace: !next } as never)
  const open = grade && state === 'ready' && canEdit && !data.shiftOptionsLoading ? (grade === NEW_GRADE ? (canEditGrades ? null : undefined) : data.rows.some((r) => r.code === grade) ? grade : undefined) : undefined
  const caption = [yearName ? k('yearCaption', { year: yearName }) : null, ...(phone ? [] : summaryParts(data, k, n))]
    .filter(Boolean)
    .join(' · ')

  const view = {
    data,
    state,
    caption,
    canOpen: canEdit,
    canAdd: canEditGrades,
    canAddClassroom,
    canEditShift,
    stepState: stepStateOf(data),
    onOpen: (code: string) => go(code),
    onAdd: () => go(NEW_GRADE),
  } as const

  if (phone) {
    return (
      <>
        <PhoneClasses {...view} back={back} />
        {open !== undefined && <Sheet data={data} schoolId={schoolId} code={open} yearName={yearName} canAddClassroom={canAddClassroom} onClose={() => go()} />}
      </>
    )
  }
  if (open !== undefined) return <Form data={data} schoolId={schoolId} code={open} yearName={yearName} canAddClassroom={canAddClassroom} onClose={() => go()} />
  return <DeskClasses {...view} />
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
