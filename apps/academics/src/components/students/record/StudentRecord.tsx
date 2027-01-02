/**
 * A student's record (design 2.0, academics/students/record): who this is,
 * what needs the reader now, then grouped one-line rows that push one level.
 * A reader sees only their rows, and a field the server leaves out reads
 * "Not shown to you", never "No" or "None".
 *
 * Not drawn here, for want of a read or a write: Coming up (homework and exam
 * dates for one student), the ID card and the Remind job.
 */
import { useTakesPaymentFromRecord } from '../../../lib/school/counter'
import { useContext, useEffect, useState, Fragment } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Banknote, Pencil, Phone, Wallet, type LucideIcon, Send } from 'lucide-react'
import { ABACContext } from '@edforge/abac'
import { RecordColumns, RecordGroup, RecordMore, RecordPageHead, RecordRow, recordButton } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { schoolDayOf, useSchoolSettings, useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { markedElsewhere, statusGroup } from '../../../lib/school/students'
import { homeClassroom, relationshipLabel } from '../../../lib/school/studentRecord'
import { lateWhat, unexplained, type RecordPageId } from '../../../lib/school/record'
import { isOmitted } from '../../../lib/school/optional-fields'
import { useStudentDocuments } from '../../../hooks/useStudentDocuments'
import { gradeName } from '../../school/curriculum/labels'
import { ComingUp, RecordSubPage } from './RecordPages'
import { AbsenceReasonSheet } from './AbsenceReasonSheet'
import { useAbsenceReason } from './useAbsenceReason'
import { useRemindFamily } from './useRemindFamily'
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
  /** Starts "leaving the school"; left out for a reader who may not move the student. */
  onLeave?: () => void
}

export function useRecordFormat() {
  const i18n = useAcademicsI18n()
  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings }, { platformLanguage: i18n.i18n.language })
  const { format } = useSchoolDate()
  return {
    ...i18n,
    money: formatWhole,
    k: (key: string, o?: Record<string, unknown>) => i18n.t(`studentRecord.${key}`, o),
    // Dates read in the school's calendar.
    day: (value: string) => format(value.slice(0, 10), 'monthDay'),
    fullDay: (value: string) => format(value.slice(0, 10), 'medium'),
    longDay: (value: string) => format(value.slice(0, 10), 'monthDayLong'),
    monthName: (value: string) => format(value.slice(0, 10), 'monthDayLong').replace(/[\d०-९]+/g, '').trim(),
    monthKey: (value: string) => format(value.slice(0, 10), 'numeric', { dateFormat: 'YYYY/MM/DD', language: 'en' }).slice(0, 7),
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

export function StudentRecord({ student, data, page: asked, actions, canEdit, onLeave }: StudentRecordProps) {
  const navigate = useNavigate()
  const { k, t, money, day, fullDay } = useRecordFormat()
  const timeZone = useSchoolSettings()?.timezone
  const { sees } = data
  const page = allowedPage(asked, sees, canEdit)
  useFramePage()

  const open = (next: RecordPageId | null) =>
    void navigate({ to: '/students/$studentId', params: { studentId: student.studentId }, search: next ? { tab: next } : {} })

  // A page one level down starts at its top.
  useEffect(() => {
    document.getElementById('main-content')?.scrollTo?.(0, 0)
  }, [page])

  const reader = useContext(ABACContext)?.user
  const crumb = student.fullName ?? `${student.firstName} ${student.lastName}`
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: student.studentId, label: crumb } }))
  }, [student.studentId, crumb])
  const owing = data.money?.owing ?? 0
  // Who takes money from a record: the admin and the accountant (the principal at the counter).
  const takes = useTakesPaymentFromRecord(student.schoolId)
  const pays = owing > 0 && ((sees.takePayment && takes) || data.persona === 'parent')
  const takeWords = data.persona === 'parent' ? 'Pay {amount}' : 'Take {amount}'
  const take = () => navigateApp(data.persona === 'parent' ? '/parent-portal/fees' : `/finance/counter?studentId=${encodeURIComponent(student.studentId)}`)
  const job = pays && (!page || page === 'fees')
  // The admin and the accountant remind from a record, as drawn.
  const remind = useRemindFamily({ studentId: student.studentId, schoolId: data.schoolId, enabled: owing > 0 && (data.persona === 'admin' || data.persona === 'accountant'), k, day })
  const missed = data.sees.reason && data.term ? unexplained(data.term)[0] : undefined
  // The student's own classroom; where every class has a subject, the classes that marked the day.
  const ownClass = homeClassroom(student.classrooms)?.classroomId
  const absence = useAbsenceReason({
    studentId: student.studentId,
    schoolId: student.schoolId,
    classroomIds: ownClass ? [ownClass] : missed?.sectionId ? [missed.sectionId] : (missed?.classIds ?? []),
    enabled: data.persona === 'teacher' && !!missed,
  })
  const asks = absence.homeroom && !!missed && !page
  const [asking, setAsking] = useState(false)

  const reach = useGuardianReach({ studentId: student.studentId, schoolId: data.schoolId }, { enabled: !data.sees.family })

  useDockPlace({
    shape: 'record',
    kind: 'Student',
    state: (job || (remind && (!page || page === 'fees'))) ? 'owes' : asks ? 'absence-no-reason' : 'default',
    values: { amount: money(owing), name: student.firstName },
    jobs: job || (remind && (!page || page === 'fees'))
      ? { ...(remind && { Remind: { onPress: remind, style: 'quiet' as const } }), ...(job && { [takeWords]: { onPress: take, style: 'filled' as const } }) }
      : asks ? { 'Add a reason': { onPress: () => setAsking(true), style: 'filled' } } : undefined,
    more: page ? undefined : actions.map((m) => ({ label: m.label, icon: m.icon, onPress: m.onSelect, destructive: m.destructive })),
    moreLook: 'record',
    back: page
      ? { label: student.fullName ?? student.firstName, onPress: () => open(null) }
      : sees.family
        ? { label: k('today'), href: '/home' }
        : { label: k('students'), href: '/academics/students' },
  })

  const home = homeClassroom(student.classrooms)
  const allowed = student.guardians?.filter((g) => reach(g) === 'allowed') ?? []
  const callable = allowed.find((g) => g.isPrimary) ?? allowed[0]
  const own = student.guardians?.filter((g) => !g.contactRestricted) ?? []
  const primary = callable ?? own.find((g) => g.isPrimary) ?? own[0]
  const askOffice = !callable && !!primary && reach(primary) === 'unchecked'
  const primaryName = primary ? `${primary.firstName} ${primary.lastName}` : ''
  const fullName = student.fullName ?? `${student.firstName} ${student.lastName}`
  // The first year at this school, from the record's own history.
  const first = [...(student.enrollmentHistory ?? [])]
    .filter((e) => e.schoolId === student.schoolId && e.gradeLevel)
    .sort((a, b) => (a.enrollmentDate ?? '').localeCompare(b.enrollmentDate ?? ''))[0]
  const classroomHref = home && !sees.family ? `/academics/classrooms/${home.classroomId}` : undefined
  const className = home?.name || gradeName(student.currentGradeLevel, t)
  const classroom = classroomHref ? (
    <a
      key="class"
      href={classroomHref}
      className="font-semibold text-tint-ink no-underline"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        void navigate({ to: '/classrooms/$sectionId' as never, params: { sectionId: home!.classroomId } as never })
      }}
    >
      {className}
    </a>
  ) : (
    className
  )
  const context = [
    statusGroup(student.status) === 'left' ? t('school.students.status.left') : '',
    classroom,
    home?.teacherName ? k('homeroom', { name: home.teacherName }) : '',
  ].filter(Boolean)

  const guardians = student.guardians ?? []
  const named = (g: (typeof guardians)[number]) => `${g.firstName} ${g.lastName}`
  // A parent reads their own name as "You"; everyone else reads who each guardian is to the student.
  const same = (a?: string, b?: string) => !!a && a.toLowerCase() === b?.toLowerCase()
  const me = data.persona === 'parent' ? guardians.find((g) => same(g.email, reader?.email) || same(named(g), reader?.name)) : undefined
  const familyWords = me
    ? guardians.length > 1
      ? k('youAnd', { name: guardians.filter((g) => g !== me).map(named).join(' · ') })
      : k('you')
    : guardians.map((g) => `${named(g)}, ${relationshipLabel(g.relationship, t).toLocaleLowerCase()}`).join(' · ')

  const sheet = asking && missed && (
    <AbsenceReasonSheet
      name={student.firstName}
      day={fullDay(missed.date)}
      saving={absence.saving}
      onSave={(reason) => absence.save(missed, reason, () => setAsking(false))}
      onClose={() => setAsking(false)}
    />
  )

  if (page) {
    return (
      <>
        <RecordSubPage
          page={page}
          student={student}
          data={data}
          canEdit={canEdit}
          onBack={() => open(null)}
          onOpen={open}
          onLeave={onLeave}
          onAddReason={absence.homeroom ? () => setAsking(true) : undefined}
        />
        {sheet}
      </>
    )
  }

  return (
    <>
      <RecordPageHead
        name={fullName}
        personKind="student"
        context={context.map((part, i) => (
          <Fragment key={i}>
            {i > 0 && ' · '}
            {part}
          </Fragment>
        ))}
        line={!sees.family && primary ? [k('familyLine', { name: primaryName, relationship: relationshipLabel(primary.relationship, t).toLocaleLowerCase() }), askOffice ? k('askOffice') : '', markedElsewhere(primary) ? k('contactElsewhere') : ''].filter(Boolean).join(' · ') : undefined}
        contactLabel={primary ? k('contact', { name: primaryName }) : undefined}
        contact={!sees.family && callable?.phone ? [{ label: k('call'), icon: <Phone aria-hidden="true" />, href: `tel:${callable.phone}` }] : undefined}
        actions={
          <>
            {asks && (
              <button type="button" className={recordButton.filled} onClick={() => setAsking(true)}>
                <Pencil aria-hidden="true" />
                {k('addReason')}
              </button>
            )}
            {remind && (
              <button type="button" className={recordButton.gray} onClick={remind}>
                <Send aria-hidden="true" />
                {k('remind')}
              </button>
            )}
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
            <Attention data={data} reasonFailed={absence.failed} onOpen={open} />
            <RecordGroup heading={k('thisTerm')}>
              {sees.attendance && (
                <RecordRow title={k('attendance')} sub={attendanceLine(data, k, day)} after={<TermStrip data={data} />} onPress={() => open('attendance')} />
              )}
              {sees.grades && <RecordRow title={k('grades')} sub={gradesLine(data, k, day, timeZone)} onPress={() => open('grades')} />}
              {sees.fees && <RecordRow title={k('fees')} sub={data.moneyFailed ? k('loadFailed') : data.money ? (owing > 0 ? k('owing', { amount: money(owing) }) : k('nothingOwing')) : undefined} onPress={() => open('fees')} />}
            </RecordGroup>
            <ComingUp data={data} onOpen={sees.grades ? () => open('grades') : undefined} />
          </>
        }
        end={
          <>
            <RecordGroup heading={k('familyAndHealth')}>
              <RecordRow
                title={k('family')}
                sub={familyWords || undefined}
                onPress={() => open('family')}
              />
              <HealthRow student={student} data={data} onOpen={open} />
            </RecordGroup>
            <RecordGroup heading={k('record')} tone="quiet">
              <RecordRow title={k('details')} sub={[student.studentNumber ? k('studentId', { id: student.studentNumber }) : '', first ? k('hereSince', { grade: gradeName(first.gradeLevel, t) }) : ''].filter(Boolean).join(' · ') || undefined} onPress={() => open('details')} />
              {sees.papers && <PapersRow student={student} family={sees.family} onPress={() => open('documents')} />}
              {!sees.family && <RecordRow title={k('whatChanged')} sub={changeLine(student, k, t, day)} onPress={() => open('history')} />}
            </RecordGroup>
          </>
        }
      />
      {sheet}
    </>
  )
}

type Words = ReturnType<typeof useRecordFormat>['k']

/** The latest published results: which exam, where the reader can be told, and the day they came out. */
function gradesLine(data: StudentRecordData, k: Words, day: (date: string) => string, timeZone?: string): string {
  if (data.cardsFailed) return k('loadFailed')
  if (data.cardsPending) return k('loading')
  const card = data.cards[data.cards.length - 1]
  if (!card) return k('gradesNone')
  const published = card.publishedAt ? k('published', { date: day(schoolDayOf(card.publishedAt, timeZone) ?? '') }) : k('gradesPublished')
  return [data.examName(card.examId), published].filter(Boolean).join(' · ')
}

/** Conditions and allergies only; nothing for a reader whose medical fields were left out. */
function healthLine(student: StudentProfileResponseDto, k: Words): string | undefined {
  if (isOmitted(student, 'medicalInfo')) return undefined
  const m = student.medicalInfo
  const allergies = m?.allergies?.join(', ')
  const line = [m?.conditions?.join(', '), allergies ? k('allergyLine', { names: allergies }) : ''].filter(Boolean).join(' · ')
  if (line) return line
  // Something else may be recorded (medications, a plan, a doctor): then the row says nothing.
  const recorded = Object.values(m ?? {}).some((v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.values(v).some(Boolean) : v))
  return recorded ? undefined : k('nothingRecorded')
}

/** The newest entry on the What changed page. */
function changeLine(student: StudentProfileResponseDto, k: Words, t: Parameters<typeof gradeName>[1], day: (date: string) => string): string | undefined {
  const last = [...(student.enrollmentHistory ?? [])].sort((a, b) => b.enrollmentDate.localeCompare(a.enrollmentDate))[0]
  return last && `${k('enteredGrade', { grade: gradeName(last.gradeLevel, t) })} · ${day(last.enrollmentDate.slice(0, 10))}`
}

/** What is on file, read only for someone the papers are shown to. */
function PapersRow({ student, family, onPress }: { student: StudentProfileResponseDto; family: boolean; onPress: () => void }) {
  const { k, t } = useRecordFormat()
  const list = useStudentDocuments(student.studentId, student.schoolId ?? '')
  const ready = (list.data?.items ?? []).filter((d) => d.status === 'ready')
  const first = ready.find((d) => d.documentType === 'birth_certificate') ?? ready[0]
  const name = first && ((first.documentType === 'other' && first.documentTitle) || t(`school.students.documents.type.${first.documentType}`))
  const sub = list.isError && !list.data
    ? k('loadFailed')
    : !list.data
      ? undefined
      : !first
        ? k('papersNone')
        : family
          ? k('papersReady', { count: ready.length })
          : ready.length === 1
            ? name
            : k('papersAndMore', { first: name, count: ready.length - 1 })
  // A custom title is the school's own words, so it stays out of session replay.
  return <RecordRow title={k('papers')} sub={sub && <span data-clarity-mask="true">{sub}</span>} onPress={onPress} />
}

function attendanceLine(data: StudentRecordData, k: Words, day: (date: string) => string): string | undefined {
  if (data.marksFailed || data.periodsFailed) return k('loadFailed')
  if (!data.term) return undefined
  if (!data.term.days.length) return k('notMarkedYet')
  const since = data.periodStart
  const absent = since ? data.term.absent.filter((d) => d.date >= since) : data.term.absent
  if (!absent.length) return k(since ? 'noAbsencesTerm' : 'noAbsences')
  return k(since ? 'absentDaysTerm' : 'absentDays', { count: absent.length, date: day(absent.map((d) => d.date).sort().at(-1)!) })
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

function Attention({ data, reasonFailed, onOpen }: { data: StudentRecordData; reasonFailed?: boolean; onOpen: (page: RecordPageId) => void }) {
  const { k, money, day, formatDate, i18n } = useRecordFormat()
  const weekday = (date: string) => formatDate(date.slice(0, 10), { weekday: 'long' })
  const late = data.money?.late
  const what = late && lateWhat(late.bill, i18n.language)
  const missing = data.sees.reason && data.term ? unexplained(data.term)[0] : undefined
  if (!late && !missing) return null
  return (
    <RecordGroup heading={k('needsAttention')} tone="now">
      {late && (
        <RecordRow title={k(what!.key, { count: late.days, fee: what!.fee, period: what!.period })} sub={k('dueOn', { amount: money(late.bill.amountDue), date: day(late.bill.dueDate) })} subTone="warn" onPress={() => onOpen('fees')} />
      )}
      {missing && <RecordRow title={k('absenceNoReason', { date: day(missing.date) })} sub={reasonFailed ? k('loadFailed') : weekday(missing.date)} subTone="warn" onPress={() => onOpen('attendance')} />}
    </RecordGroup>
  )
}

function HealthRow({ student, data, onOpen }: { student: StudentProfileResponseDto; data: StudentRecordData; onOpen: (page: RecordPageId) => void }) {
  const { k } = useRecordFormat()
  if (data.sees.health) {
    const line = healthLine(student, k)
    return <RecordRow title={k('health')} sub={line && <span data-clarity-mask="true">{line}</span>} onPress={() => onOpen('health')} />
  }
  if (data.alert) return <RecordRow title={k('staffMustKnow')} sub={data.alert.alert} subTone="warn" />
  // No line is not the same as knowing there is none.
  if (data.alertFailed) return <RecordRow title={k('staffMustKnow')} sub={k('loadFailed')} />
  return <RecordRow title={k('health')} sub={k('healthClosed')} />
}
