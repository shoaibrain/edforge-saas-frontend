/** A record's pages, one level down (design 2.0, academics/students/record). */
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { ChevronLeft, Phone, Printer, Pencil } from 'lucide-react'
import { formatSchoolTime } from '@edforge/date-utils'
import { RecordColumns, RecordGroup, RecordRow, recordButton, type RecordRowJob } from '@edforge/ui'
import { useDockOwnsBack } from '@edforge/config/dock-place'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { isNgScore } from '../../../lib/exams/cards'
import { isOmitted } from '../../../lib/school/optional-fields'
import { homeClassroom, relationshipLabel } from '../../../lib/school/studentRecord'
import { unexplained, termMonths, type StripCell, type RecordPageId, type TermDay } from '../../../lib/school/record'
import { ABSENT_REASONS, LATE_REASONS } from '../../attendance/take-attendance/ReasonSheet'
import { useStudentFamily } from '../../../hooks/useFamily'
import { useGuardianReach } from '../../../hooks/useGuardianReach'
import { gradeName } from '../../school/curriculum/labels'
import { FamilyTab } from '../profile/FamilyTab'
import { DocumentsTab } from '../profile/DocumentsTab'
import { useStudentProfileActions } from '../../../hooks'
import { useGuardianLinkRepair } from '../profile/useGuardianLinkRepair'
import { AddGuardianModal } from '../profile/AddGuardianModal'
import { EditGuardianModal } from '../profile/EditGuardianModal'
import { HealthAlert } from './HealthAlert'
import { usePrintReportCard } from './usePrintReportCard'
import { useRecordFormat } from './StudentRecord'
import type { StudentRecordData } from './useStudentRecord'
import { markedElsewhere } from '../../../lib/school/students'

export interface RecordSubPageProps {
  page: RecordPageId
  student: StudentProfileResponseDto
  data: StudentRecordData
  canEdit: boolean
  onBack: () => void
  onOpen: (page: RecordPageId) => void
  onLeave?: () => void
  /** The homeroom teacher's job on an absence with no reason. */
  onAddReason?: () => void
}

const REASONS = new Set<string>([...ABSENT_REASONS, ...LATE_REASONS])

const TITLE: Record<RecordPageId, string> = {
  attendance: 'attendance',
  grades: 'grades',
  fees: 'fees',
  family: 'family',
  health: 'health',
  details: 'details',
  history: 'whatChanged',
  guardians: 'guardians',
  documents: 'papers',
}

export function RecordSubPage(props: RecordSubPageProps) {
  const { page, student, onBack } = props
  const { k } = useRecordFormat()
  const dockHasBack = useDockOwnsBack()
  const name = student.fullName ?? `${student.firstName} ${student.lastName}`
  return (
    <>
      {!dockHasBack && (
        <button type="button" className={recordButton.plain} onClick={onBack}>
          <ChevronLeft aria-hidden="true" />
          {name}
        </button>
      )}
      <h1 className="mb-5 mt-1 text-3xl font-bold leading-9 tracking-[-0.02em] text-text-primary phone:text-phone-title1 phone:leading-8.5">{k(TITLE[page])}</h1>
      <Page {...props} />
    </>
  )
}

function Page(props: RecordSubPageProps) {
  switch (props.page) {
    case 'attendance':
      return <Attendance {...props} />
    case 'grades':
      return <Grades {...props} />
    case 'fees':
      return <Fees {...props} />
    case 'family':
      return <Family {...props} />
    case 'health':
      return <Health {...props} />
    case 'details':
      return <Details {...props} />
    case 'history':
      return <History {...props} />
    case 'guardians':
      return <Guardians {...props} />
    case 'documents':
      return <DocumentsTab studentId={props.student.studentId} schoolId={props.student.schoolId} canEdit={props.canEdit} family={props.data.sees.family} />
  }
}

/** A row that only tells: what it is, and under it what it says. */
function Fact({ label, value, sub }: { label: ReactNode; value?: ReactNode; sub?: ReactNode }) {
  return <RecordRow title={label} sub={sub} value={value} light />
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mx-4 mb-6 mt-0 text-phone-footnote leading-4.5 text-text-secondary">{children}</p>
}

const CELL: Record<StripCell, string> = {
  present: 'bg-state-neutral-mark opacity-55',
  absent: 'bg-state-danger-mark',
  late: 'bg-state-warning-mark',
  none: 'shadow-[inset_0_0_0_1px_rgb(var(--separator))]',
  off: 'flex-[0.35]!',
  today: 'bg-text-primary',
  ahead: 'shadow-[inset_0_0_0_1px_rgb(var(--separator))] opacity-60',
}

function Attendance({ data, onAddReason }: RecordSubPageProps) {
  const { k, day, longDay, monthName, monthKey, i18n } = useRecordFormat()
  // A register's clock time is the school's already; a full timestamp is read in the school's zone.
  const clock = (at: string) =>
    /^\d{2}:\d{2}/.test(at)
      ? formatSchoolTime(`2000-01-01T${at.slice(0, 5)}:00Z`, { timeZone: 'UTC', language: i18n.language })
      : formatSchoolTime(at, { language: i18n.language })
  const t = data.term
  if (data.marksFailed) return <Note>{k('loadFailed')}</Note>
  if (!t) return <Note>{k('loading')}</Note>
  if (!t.days.length) return <Note>{k('notMarkedYet')}</Note>
  const noReason = new Set(data.sees.reason ? unexplained(t).map((d) => d.date) : [])
  // A note says more than the reason it was filed under.
  const reasonWords = (d: TermDay) => d.note ?? (d.reason ? (REASONS.has(d.reason) ? k(`reasons.${d.reason}`) : d.reason) : undefined)
  // Newest month first, each under its own name.
  const byMonth = (days: readonly TermDay[], heading: string, line: (d: TermDay) => string, job?: (d: TermDay) => RecordRowJob | undefined) =>
    [...new Set([...days].reverse().map((d) => monthKey(d.date)))].map((m) => (
      <RecordGroup key={m} heading={k(heading, { month: monthName(days.find((d) => monthKey(d.date) === m)!.date) })}>
        {days.filter((d) => monthKey(d.date) === m).map((d) => (
          <RecordRow
            key={d.date}
            title={
              <span className="flex gap-4">
                <span className="w-24 flex-none text-phone-footnote font-semibold tabular-nums">{longDay(d.date)}</span>
                <span className="min-w-0 font-normal">{line(d)}</span>
              </span>
            }
            light
            job={job?.(d)}
          />
        ))}
      </RecordGroup>
    ))
  // One question at a time, the latest first.
  const asked = data.sees.reason ? unexplained(t)[0]?.date : undefined
  const reasonJob = (d: TermDay) => (onAddReason && d.date === asked ? { label: k('addReason'), icon: <Pencil aria-hidden="true" />, onPress: onAddReason } : undefined)
  return (
    <RecordColumns
      start={
        <section className="mb-6 rounded-xl bg-background-secondary p-5">
          <p className="m-0 mb-3.5 flex items-end gap-4">
            <span className="text-3xl font-bold tabular-nums text-text-primary">{k('percent', { value: t.rate })}</span>
            <span className="pb-1 text-phone-footnote text-text-secondary">{k('atSchoolSince', { date: day(t.days[0]!.date) })}</span>
          </p>
          <div role="img" aria-label={k('termSummary', { days: t.days.length, absent: t.absent.length, late: t.late.length })} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
            {termMonths(t.days, data.today, monthKey).map((m) => (
              <Fragment key={m.month}>
                <span className="text-phone-footnote font-semibold text-text-secondary">{monthName(m.month)}</span>
                <span className="flex h-6 items-stretch gap-0.5">
                  {m.cells.map((c, i) => (
                    <i key={i} className={`min-w-0 flex-1 rounded-[3px] ${CELL[c]}`} />
                  ))}
                </span>
              </Fragment>
            ))}
          </div>
          <p className="m-0 mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-text-secondary">
            {(['present', 'absent', 'late', 'none'] as const).map((c) => (
              <span key={c} className="inline-flex items-center gap-1.5">
                <i aria-hidden="true" className={`inline-block h-3.5 w-2 rounded-sm ${CELL[c]}`} />
                {k(`key.${c}`)}
              </span>
            ))}
          </p>
        </section>
      }
      end={
        <>
          {byMonth(t.absent, 'absentIn', (d) => reasonWords(d) ?? (noReason.has(d.date) ? k('noReason') : k(d.status === 'excused' ? 'excused' : 'absentWord')), reasonJob)}
          {byMonth(t.late, 'lateIn', (d) => reasonWords(d) ?? (d.at ? k('inAt', { time: clock(d.at) }) : k('lateWord')))}
          {!t.absent.length && !t.late.length && <Note>{k('noAbsences')}</Note>}
          {data.lateFailed && <Note>{k('lateNotLoaded')}</Note>}
        </>
      }
    />
  )
}

/** What is ahead for this student. Nothing is drawn when nothing is. */
export function ComingUp({ data, onOpen }: { data: RecordSubPageProps['data']; onOpen?: () => void }) {
  const { k, formatDate, day: monthDay } = useRecordFormat()
  const navigate = useNavigate()
  const day = (iso: string) => `${formatDate(iso, { weekday: 'short' })}, ${monthDay(iso)}`
  if (!data.upcoming.length && !data.homework.length && !data.comingFailed) return null
  return (
    <RecordGroup heading={k('comingUp')}>
      {data.homework.map((h) => (
        <RecordRow
          key={h.itemId}
          title={h.title}
          sub={h.about}
          value={day(h.dueDate)}
          // A family's way into a classroom is their own Today, not the staff's classroom page.
          onPress={data.sees.family ? undefined : () => navigate({ to: '/academics/classrooms/$sectionId', params: { sectionId: h.sectionId } } as never)}
        />
      ))}
      {data.upcoming.map((e) => (
        <RecordRow
          key={e.examId}
          title={e.examName}
          sub={e.papers ? k('papersCount', { count: e.papers }) : undefined}
          value={day(e.startDate.slice(0, 10))}
          onPress={onOpen}
        />
      ))}
      {data.comingFailed && <RecordRow title={k('loadFailed')} light />}
    </RecordGroup>
  )
}

function Grades({ student, data }: RecordSubPageProps) {
  const { k, fullDay, formatNumber } = useRecordFormat()
  const card = data.cards[data.cards.length - 1]
  // A family has no read of the exam the print needs, so none is asked for.
  const print = usePrintReportCard(data.sees.family ? undefined : card, student.schoolId)
  const prints = data.persona === 'admin' || data.persona === 'principal' || data.persona === 'vice-principal'
  if (data.cardsFailed) return <Note>{k('loadFailed')}</Note>
  if (data.cardsPending) return <Note>{k('loading')}</Note>
  if (!card) return <><Note>{k('gradesNone')}</Note><ComingUp data={data} /></>
  return (
    <>
    <RecordGroup heading={card.publishedAt ? k('published', { date: fullDay(card.publishedAt) }) : undefined} aria-label={k('grades')}>
      {card.courseScores.map((c) => (
        <Fact
          key={c.courseId}
          label={c.courseName ?? c.courseId}
          sub={
            [
              // Where a subject is scored in parts (theory, practical), each part's marks are on the card.
              ...(c.components ?? []).map((p) => (p.obtained == null ? '' : k('part', { part: p.label ?? p.code, obtained: formatNumber(p.obtained), full: formatNumber(p.fullMarks) }))),
              c.classAverage == null ? '' : k('classAverage', { value: formatNumber(Math.round(c.classAverage)) }),
            ]
              .filter(Boolean)
              .join(' · ') || undefined
          }
          value={isNgScore(c) ? <span className="text-state-danger-ink">NG</span> : c.notGraded ? k('notGraded') : [c.rawScore == null ? '' : formatNumber(c.rawScore), c.grade].filter(Boolean).join(' · ')}
        />
      ))}
    </RecordGroup>
      {prints && print && (
        <button type="button" className={recordButton.plain} onClick={print}>
          <Printer aria-hidden="true" />
          {k('reportCard')}
        </button>
      )}
      <ComingUp data={data} />
    </>
  )
}

function Fees({ data, student }: RecordSubPageProps) {
  const { k, money, day } = useRecordFormat()
  const m = data.money
  if (!m) return <Note>{data.moneyFailed ? k('loadFailed') : k('loading')}</Note>
  return (
    <>
      <Note>{m.owing > 0 ? k('owing', { amount: money(m.owing) }) : k('nothingOwing')}</Note>
      {m.bills.length > 0 && (
        <RecordGroup aria-label={k('fees')}>
          {m.bills.map((b) => (
            <RecordRow
              key={b.id}
              title={k('billDue', { date: day(b.dueDate) })}
              sub={b.amountDue > 0 ? (b.dueDate.slice(0, 10) < data.today ? k('billLate') : k('billOpen')) : k('billPaid')}
              subTone={b.amountDue > 0 && b.dueDate.slice(0, 10) < data.today ? 'warn' : undefined}
              value={money(b.amountDue > 0 ? b.amountDue : b.grandTotal)}
              strongValue
            />
          ))}
        </RecordGroup>
      )}
      {!data.sees.family && (
        <RecordGroup aria-label={k('familyAccount')}>
          <RecordRow title={k('familyAccount')} href={`/finance/accounts/${student.studentId}`} />
        </RecordGroup>
      )}
    </>
  )
}

function Family({ student, data, canEdit, onOpen }: RecordSubPageProps) {
  const { k, t } = useRecordFormat()
  const family = useStudentFamily(student.studentId, data.schoolId, { enabled: !data.sees.family })
  const siblings = (family.data?.siblings ?? []).filter((s) => s.studentId !== student.studentId)
  const reach = useGuardianReach({ studentId: student.studentId, schoolId: data.schoolId }, { enabled: !data.sees.family })
  const address = student.contactInfo?.address
  const home = address ? [address.street1, address.city].filter(Boolean).join(', ') : ''
  return (
    <>
      {isOmitted(student, 'guardians') ? (
        <RecordGroup heading={k('parents')}>
          <Fact label={k('parents')} sub={k('notShown')} />
        </RecordGroup>
      ) : (
        <RecordGroup heading={k('parents')}>
          {(student.guardians ?? []).map((g) => {
            const may = reach(g)
            const phone = may === 'allowed' ? g.phone : undefined
            return (
              <RecordRow
                key={g.guardianId ?? `${g.firstName} ${g.lastName}`}
                title={`${g.firstName} ${g.lastName}`}
                // A contact-restricted guardian never gets Call, and a family is never told which adult that is.
                sub={[relationshipLabel(g.relationship, t), may === 'restricted' ? (data.sees.family ? '' : k('contactRestricted')) : may === 'unchecked' ? k('askOffice') : phone, !data.sees.family && may !== 'restricted' && markedElsewhere(g) ? k('contactElsewhere') : ''].filter(Boolean).join(' · ')}
                job={!data.sees.family && phone ? { label: k('call'), icon: <Phone aria-hidden="true" />, onPress: () => window.location.assign(`tel:${phone}`) } : undefined}
              />
            )
          })}
        </RecordGroup>
      )}
      {siblings.length > 0 && (
        <RecordGroup heading={k('alsoHere')}>
          {siblings.map((s) => (
            <RecordRow key={s.studentId} title={s.studentName} href={`/academics/students/${s.studentId}`} />
          ))}
        </RecordGroup>
      )}
      {home && (
        <RecordGroup heading={k('home')}>
          <Fact label={home} />
        </RecordGroup>
      )}
      {canEdit && (
        <button type="button" className={recordButton.gray} onClick={() => onOpen('guardians')}>
          {k('manageGuardians')}
        </button>
      )}
    </>
  )
}

/** Adding, editing and linking guardians stay on the panel that already does them. */
function Guardians({ student, canEdit }: RecordSubPageProps) {
  const actions = useStudentProfileActions()
  const repair = useGuardianLinkRepair(student.studentId, student.schoolId)
  return (
    <>
      <FamilyTab
        student={student}
        schoolId={student.schoolId}
        onAddGuardian={actions.openAddGuardian}
        onEditGuardian={actions.openEditGuardian}
        onRepairLink={repair.repair}
        repairingId={repair.repairingId}
        canEdit={canEdit}
      />
      <GuardianDialogs student={student} actions={actions} />
    </>
  )
}

function GuardianDialogs({ student, actions }: { student: StudentProfileResponseDto; actions: ReturnType<typeof useStudentProfileActions> }) {
  return (
    <>
      <AddGuardianModal open={actions.addGuardianModalOpen} onClose={() => actions.setAddGuardianModalOpen(false)} student={student} />
      <EditGuardianModal open={actions.editGuardianId !== null} onClose={actions.closeEditGuardian} student={student} guardianId={actions.editGuardianId} />
    </>
  )
}

function Health({ student, data }: RecordSubPageProps) {
  const { k } = useRecordFormat()
  // Until the line is read, the nurse is not offered to write over it.
  const alert = data.writesAlert && !data.alertFailed && !data.alertLoading ? (
    <HealthAlert student={student} alert={data.alert} />
  ) : data.alert ? (
    <RecordGroup heading={k('staffMustKnow')}>
      <Fact label={data.alert.alert} sub={data.alert.source === 'record' ? k('fromRecord') : data.alert.updatedByName} />
    </RecordGroup>
  ) : null
  if (isOmitted(student, 'medicalInfo')) {
    return (
      <>
        {alert}
        {data.alertFailed && <Note>{k('loadFailed')}</Note>}
        <RecordGroup heading={k('healthRecord')}>
          <Fact label={k('healthRecord')} sub={k('notShown')} />
        </RecordGroup>
      </>
    )
  }
  const m = student.medicalInfo
  const rows: [string, string | undefined][] = [
    ['conditions', m?.conditions?.join(', ')],
    ['allergies', m?.allergies?.join(', ')],
    ['medications', m?.medications?.join(', ')],
    ['dietary', m?.dietaryRestrictions?.join(', ')],
    ['healthNotes', m?.notes],
    ['bloodType', m?.bloodType],
    ['physician', [m?.physicianName, m?.physicianPhone].filter(Boolean).join(' · ')],
    ['insurance', m?.insuranceProvider],
  ]
  const said = rows.filter(([, value]) => value)
  return (
    <>
      {alert}
      {data.writesAlert && data.alertFailed && <Note>{k('loadFailed')}</Note>}
      <RecordGroup aria-label={k('health')}>
        {said.length ? said.map(([key, value]) => <Fact key={key} label={k(key)} sub={value} />) : <Fact label={k('nothingRecorded')} />}
      </RecordGroup>
    </>
  )
}

function Details({ student, data, onLeave }: RecordSubPageProps) {
  const { k, t, fullDay } = useRecordFormat()
  const hidden = (field: string) => (isOmitted(student, field) ? k('notShown') : undefined)
  const home = homeClassroom(student.classrooms)
  const current = student.currentEnrollment
  return (
    <>
    <RecordColumns
      start={
        <>
          <RecordGroup heading={k('profile')}>
            <Fact label={k('name')} sub={student.fullName} />
            <Fact label={k('born')} sub={student.dateOfBirth ? fullDay(student.dateOfBirth) : k('notRecorded')} />
            <Fact label={k('sex')} sub={student.gender ? t(`gender.${student.gender}`) : k('notRecorded')} />
            <Fact label={k('studentIdLabel')} sub={student.studentNumber ?? k('notRecorded')} />
          </RecordGroup>
          {data.sees.demographics && (
            <RecordGroup heading={k('demographics')}>
              <Fact label={k('ethnicity')} sub={hidden('ethnicity') ?? (student.ethnicity || k('notRecorded'))} />
              <Fact label={k('homeLanguage')} sub={hidden('homeLanguage') ?? (student.homeLanguage || student.primaryLanguage || k('notRecorded'))} />
              <Fact label={k('countryOfBirth')} sub={hidden('countryOfBirth') ?? (student.countryOfBirth || k('notRecorded'))} />
            </RecordGroup>
          )}
        </>
      }
      end={
        <>
          <RecordGroup heading={k('enrollment')}>
            <Fact label={k('grade')} sub={[gradeName(student.currentGradeLevel, t), home?.teacherName].filter(Boolean).join(' · ')} />
            {current && <Fact label={k('entered')} sub={fullDay(current.enrollmentDate)} />}
          </RecordGroup>
          <Support student={student} data={data} />
        </>
      }
    />
    {onLeave && (
      <button type="button" className={`${recordButton.plain} text-state-danger-fg!`} onClick={onLeave}>
        {k('isLeaving', { name: student.firstName })}
      </button>
    )}
    </>
  )
}

/** Plans and what the classroom does for them; a set the server leaves out says so. */
function Support({ student, data }: Pick<RecordSubPageProps, 'student' | 'data'>) {
  const { k, t } = useRecordFormat()
  const said = (field: string, value: string) => (isOmitted(student, field) ? k('notShown') : value)
  const yes = (on: boolean | undefined) => t(on ? 'yesNo.yes' : 'yesNo.no')
  const list = (values: readonly string[] | undefined) => values?.join(', ') || k('nothingRecorded')
  // Plans and notes are for those who read health; who teaches the student reads the accommodations alone.
  const all = data.sees.health
  if (!all && !data.sees.alert) return null
  return (
    <RecordGroup heading={k('support')}>
      {all && <Fact label={t('programs.iep')} sub={said('medicalInfo', yes(student.medicalInfo?.hasIEP))} />}
      {all && <Fact label={t('programs.plan504')} sub={said('medicalInfo', yes(student.medicalInfo?.has504Plan))} />}
      {/* The server leaves programmes out of a family's copy, so an empty row would read as none. */}
      {all && !data.sees.family && <Fact label={t('programs.specialPrograms')} sub={said('specialPrograms', list(student.specialPrograms))} />}
      <Fact label={t('programs.accommodations')} sub={said('accommodations', list(student.accommodations))} />
      {all && !data.sees.family && (student.notes || isOmitted(student, 'notes')) && <Fact label={k('staffNote')} sub={said('notes', student.notes ?? '')} />}
    </RecordGroup>
  )
}

function History({ student }: RecordSubPageProps) {
  const { k, t, fullDay } = useRecordFormat()
  const years = [...(student.enrollmentHistory ?? [])].sort((a, b) => b.enrollmentDate.localeCompare(a.enrollmentDate))
  if (!years.length) return <Note>{k('nothingRecorded')}</Note>
  return (
    <RecordGroup aria-label={k('whatChanged')}>
      {years.map((y) => (
        <RecordRow
          key={y.enrollmentId}
          title={k('enteredGrade', { grade: gradeName(y.gradeLevel, t) })}
          sub={[y.academicYearName, y.schoolName].filter(Boolean).join(' · ') || undefined}
          value={fullDay(y.enrollmentDate)}
          light
        />
      ))}
    </RecordGroup>
  )
}
