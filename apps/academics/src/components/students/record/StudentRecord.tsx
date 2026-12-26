/**
 * A student's record (design 2.0, academics/students/record): who this is,
 * what needs the reader now, then grouped one-line rows that push one level.
 * A reader sees only their rows, and a field the server leaves out reads
 * "Not shown to you", never "No" or "None".
 *
 * Not drawn here, for want of a read or a write: Coming up (homework and exam
 * dates for one student), the class teacher's "Add a reason", the nurse's
 * alert editing, the ID card and the Remind job.
 */
import { useTakesPaymentFromRecord } from '../../../lib/school/counter'
import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Banknote, MessageSquare, Phone, Wallet, type LucideIcon } from 'lucide-react'
import { useRecipients } from '@edforge/api-client/hooks'
import { RecordColumns, RecordGroup, RecordMore, RecordPageHead, RecordRow, recordButton } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../lib/i18n'
import { statusGroup } from '../../../lib/school/students'
import { homeClassroom, relationshipLabel } from '../../../lib/school/studentRecord'
import { unexplained, type RecordPageId } from '../../../lib/school/record'
import { gradeName } from '../../school/curriculum/labels'
import { RecordSubPage } from './RecordPages'
import type { StudentRecordData } from './useStudentRecord'
import { useGuardianReach } from '../../../hooks/useGuardianReach'

/** One entry of the record's More menu; the dock and the desktop menu draw it. */
export interface RecordAction {
  label: string
  icon: LucideIcon
  onSelect: () => void
  destructive?: boolean
}

export interface StudentRecordProps {
  student: StudentProfileResponseDto
  data: StudentRecordData
  page: RecordPageId | null
  actions: RecordAction[]
  canEdit: boolean
}

export function useRecordFormat() {
  const i18n = useAcademicsI18n()
  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings }, { platformLanguage: i18n.i18n.language })
  return {
    ...i18n,
    money: formatWhole,
    k: (key: string, o?: Record<string, unknown>) => i18n.t(`studentRecord.${key}`, o),
    day: (value: string) => i18n.formatDate(value.slice(0, 10), { month: 'short', day: 'numeric' }),
    fullDay: (value: string) => i18n.formatDate(value.slice(0, 10), { year: 'numeric', month: 'short', day: 'numeric' }),
  }
}

/** Pages a reader may not open fall back to the record. */
function allowedPage(page: RecordPageId | null, sees: StudentRecordData['sees'], canEdit: boolean): RecordPageId | null {
  if (!page) return null
  const closed =
    (page === 'attendance' && !sees.attendance) ||
    (page === 'grades' && !sees.grades) ||
    (page === 'fees' && !sees.fees) ||
    (page === 'health' && !sees.health) ||
    (page === 'history' && sees.family) ||
    (page === 'documents' && !sees.papers) ||
    (page === 'guardians' && !canEdit)
  return closed ? null : page
}

export function StudentRecord({ student, data, page: asked, actions, canEdit }: StudentRecordProps) {
  const navigate = useNavigate()
  const { k, t, money } = useRecordFormat()
  const { sees } = data
  const page = allowedPage(asked, sees, canEdit)
  useFramePage()

  const open = (next: RecordPageId | null) =>
    void navigate({ to: '/students/$studentId', params: { studentId: student.studentId }, search: next ? { tab: next } : {} })

  // A page one level down starts at its top.
  useEffect(() => {
    document.getElementById('main-content')?.scrollTo?.(0, 0)
  }, [page])

  const owing = data.money?.owing ?? 0
  // Who takes money from a record: the admin and the accountant (the principal at the counter).
  const takes = useTakesPaymentFromRecord(student.schoolId)
  const pays = owing > 0 && ((sees.takePayment && takes) || data.persona === 'parent')
  const takeWords = data.persona === 'parent' ? 'Pay {amount}' : 'Take {amount}'
  const take = () =>
    void navigate(
      data.persona === 'parent'
        ? { to: '/parent-portal/fees' as never }
        : ({ to: '/finance/counter', search: { studentId: student.studentId } } as never),
    )
  const job = pays && (!page || page === 'fees')

  const reach = useGuardianReach({ studentId: student.studentId, schoolId: data.schoolId }, { enabled: !data.sees.family })

  useDockPlace({
    shape: 'record',
    kind: 'Student',
    state: job ? 'owes' : 'default',
    values: { amount: money(owing), name: student.firstName },
    jobs: job ? { [takeWords]: { onPress: take, style: 'filled' } } : undefined,
    more: page ? undefined : actions.map((m) => ({ label: m.label, icon: m.icon, onPress: m.onSelect, destructive: m.destructive })),
    moreLook: 'record',
    back: page ? { label: student.fullName ?? student.firstName, onPress: () => open(null) } : { label: t('studentRecord.students'), href: '/students' },
  })

  const home = homeClassroom(student.classrooms)
  // A parent may write to the homeroom teacher from here. Offered only when the
  // server lists exactly one teacher of that name for this child.
  const teachers = useRecipients(data.schoolId, { role: 'Parent', canRead: data.persona === 'parent' })
  const named = teachers.rows.filter((r) => r.party.kind === 'staff' && r.about?.studentId === student.studentId && r.name === home?.teacherName)
  const teacher = data.persona === 'parent' && named.length === 1 ? named[0] : undefined
  const write = teacher && (() => void navigate({ to: '/messages' as never, search: { view: 'teachers', to: teacher.party.id, about: student.studentId } as never }))
  const allowed = student.guardians?.filter((g) => reach(g) === 'allowed') ?? []
  const callable = allowed.find((g) => g.isPrimary) ?? allowed[0]
  const own = student.guardians?.filter((g) => !g.contactRestricted) ?? []
  const primary = callable ?? own.find((g) => g.isPrimary) ?? own[0]
  const askOffice = !callable && !!primary && reach(primary) === 'unchecked'
  const primaryName = primary ? `${primary.firstName} ${primary.lastName}` : ''
  const fullName = student.fullName ?? `${student.firstName} ${student.lastName}`

  if (page) {
    return <RecordSubPage page={page} student={student} data={data} canEdit={canEdit} onBack={() => open(null)} onOpen={open} />
  }

  return (
    <>
      <RecordPageHead
        name={fullName}
        personKind="student"
        context={[statusGroup(student.status) === 'left' ? t('school.students.status.left') : '', gradeName(student.currentGradeLevel, t), home?.teacherName ? k('homeroom', { name: home.teacherName }) : ''].filter(Boolean).join(' · ')}
        line={!sees.family && primary ? [k('familyLine', { name: primaryName, relationship: relationshipLabel(primary.relationship, t).toLocaleLowerCase() }), askOffice ? k('askOffice') : ''].filter(Boolean).join(' · ') : undefined}
        contactLabel={teacher ? k('contactSchool') : primary ? k('contact', { name: primaryName }) : undefined}
        contact={
          teacher
            ? [{ label: k('message', { name: teacher.name }), icon: <MessageSquare aria-hidden="true" />, onPress: write, wide: true }]
            : !sees.family && callable?.phone
              ? [{ label: k('call'), icon: <Phone aria-hidden="true" />, href: `tel:${callable.phone}` }]
              : undefined
        }
        actions={
          <>
            {pays && (
              <button type="button" className={recordButton.filled} onClick={take}>
                {data.persona === 'parent' ? <Wallet aria-hidden="true" /> : <Banknote aria-hidden="true" />}
                {k(data.persona === 'parent' ? 'pay' : 'take', { amount: money(owing) })}
              </button>
            )}
            <RecordMore
              items={actions.map(({ icon: Icon, ...m }) => ({ ...m, icon: <Icon aria-hidden="true" /> }))}
            />
          </>
        }
      />
      <RecordColumns
        start={
          <>
            <Attention data={data} onOpen={open} />
            <RecordGroup heading={k('thisTerm')}>
              {sees.attendance && (
                <RecordRow title={k('attendance')} sub={attendanceLine(data, k)} after={<TermStrip data={data} />} onPress={() => open('attendance')} />
              )}
              {sees.grades && <RecordRow title={k('grades')} sub={data.cardsFailed ? k('loadFailed') : data.cards.length ? k('gradesPublished') : k('gradesNone')} onPress={() => open('grades')} />}
              {sees.fees && <RecordRow title={k('fees')} sub={data.moneyFailed ? k('loadFailed') : data.money ? (owing > 0 ? k('owing', { amount: money(owing) }) : k('nothingOwing')) : undefined} onPress={() => open('fees')} />}
            </RecordGroup>
          </>
        }
        end={
          <>
            <RecordGroup heading={k('familyAndHealth')}>
              <RecordRow
                title={k('family')}
                sub={(student.guardians ?? []).map((g) => `${g.firstName} ${g.lastName}`).join(' · ') || undefined}
                onPress={() => open('family')}
              />
              <HealthRow data={data} onOpen={open} />
            </RecordGroup>
            <RecordGroup heading={k('record')} tone="quiet">
              <RecordRow title={k('details')} sub={student.studentNumber ? k('studentId', { id: student.studentNumber }) : undefined} onPress={() => open('details')} />
              {sees.papers && <RecordRow title={k('papers')} onPress={() => open('documents')} />}
              {!sees.family && <RecordRow title={k('whatChanged')} onPress={() => open('history')} />}
            </RecordGroup>
          </>
        }
      />
    </>
  )
}

type Words = ReturnType<typeof useRecordFormat>['k']

function attendanceLine(data: StudentRecordData, k: Words): string | undefined {
  if (data.marksFailed) return k('loadFailed')
  if (!data.term) return undefined
  if (!data.term.days.length) return k('notMarkedYet')
  return data.term.absent.length ? k('absentDays', { count: data.term.absent.length }) : k('noAbsences')
}

/** Every marked school day a hairline, only the absences inked (CL-4). */
function TermStrip({ data }: { data: StudentRecordData }) {
  if (!data.term?.days.length) return null
  return (
    <span aria-hidden="true" className="mt-1.5 flex h-3 max-w-65 items-end gap-0.5">
      {data.term.days.map((d) => (
        <i key={d.date} className={d.status === 'absent' || d.status === 'excused' ? 'h-3 flex-1 rounded-[1px] bg-state-danger-mark' : 'h-1.5 flex-1 rounded-[1px] bg-separator'} />
      ))}
    </span>
  )
}

function Attention({ data, onOpen }: { data: StudentRecordData; onOpen: (page: RecordPageId) => void }) {
  const { k, money, day } = useRecordFormat()
  const late = data.money?.late
  const missing = data.sees.reason && data.term ? unexplained(data.term)[0] : undefined
  if (!late && !missing) return null
  return (
    <RecordGroup heading={k('needsAttention')} tone="now">
      {late && (
        <RecordRow title={k('feeLate', { count: late.days })} sub={k('dueOn', { amount: money(late.bill.amountDue), date: day(late.bill.dueDate) })} subTone="warn" onPress={() => onOpen('fees')} />
      )}
      {missing && <RecordRow title={k('absenceNoReason', { date: day(missing.date) })} subTone="warn" onPress={() => onOpen('attendance')} />}
    </RecordGroup>
  )
}

function HealthRow({ data, onOpen }: { data: StudentRecordData; onOpen: (page: RecordPageId) => void }) {
  const { k } = useRecordFormat()
  if (data.sees.health) return <RecordRow title={k('health')} onPress={() => onOpen('health')} />
  if (data.alert) return <RecordRow title={k('staffMustKnow')} sub={data.alert.alert} subTone="warn" />
  // No line is not the same as knowing there is none.
  if (data.alertFailed) return <RecordRow title={k('staffMustKnow')} sub={k('loadFailed')} />
  return <RecordRow title={k('health')} sub={k('healthClosed')} />
}
