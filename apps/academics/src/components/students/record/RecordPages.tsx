/** A record's pages, one level down (design 2.0, academics/students/record). */
import type { ReactNode } from 'react'
import { ChevronLeft, Phone, Printer } from 'lucide-react'
import { RecordColumns, RecordGroup, RecordRow, recordButton } from '@edforge/ui'
import { useDockOwnsBack } from '@edforge/config/dock-place'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { isNgScore } from '../../../lib/exams/cards'
import { isOmitted } from '../../../lib/school/optional-fields'
import { homeClassroom, relationshipLabel } from '../../../lib/school/studentRecord'
import { unexplained, type RecordPageId, type TermDay } from '../../../lib/school/record'
import { useStudentFamily } from '../../../hooks/useFamily'
import { useGuardianReach } from '../../../hooks/useGuardianReach'
import { gradeName } from '../../school/curriculum/labels'
import { FamilyTab } from '../profile/FamilyTab'
import { DocumentsTab } from '../profile/DocumentsTab'
import { useStudentProfileActions } from '../../../hooks'
import { useGuardianLinkRepair } from '../profile/useGuardianLinkRepair'
import { AddGuardianModal } from '../profile/AddGuardianModal'
import { EditGuardianModal } from '../profile/EditGuardianModal'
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
}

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
      return <DocumentsTab studentId={props.student.studentId} schoolId={props.student.schoolId} canEdit={props.canEdit} />
  }
}

/** A row that only tells: what it is, and under it what it says. */
function Fact({ label, value, sub }: { label: ReactNode; value?: ReactNode; sub?: ReactNode }) {
  return <RecordRow title={label} sub={sub} value={value} light />
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mx-4 mb-6 mt-0 text-phone-footnote leading-4.5 text-text-secondary">{children}</p>
}

function Attendance({ data }: RecordSubPageProps) {
  const { k, day } = useRecordFormat()
  const t = data.term
  if (data.marksFailed) return <Note>{k('loadFailed')}</Note>
  if (!t) return <Note>{k('loading')}</Note>
  if (!t.days.length) return <Note>{k('notMarkedYet')}</Note>
  const noReason = new Set(data.sees.reason ? unexplained(t).map((d) => d.date) : [])
  const list = (days: readonly TermDay[], line: (d: TermDay) => string) =>
    [...days].reverse().map((d) => <RecordRow key={d.date} title={line(d)} value={day(d.date)} light />)
  return (
    <RecordColumns
      start={
        <section className="mb-6 rounded-xl bg-background-secondary p-5">
          <p className="m-0 flex items-end gap-4">
            <span className="text-3xl font-bold tabular-nums text-text-primary">{k('percent', { value: t.rate })}</span>
            <span className="pb-1 text-phone-footnote text-text-secondary">{k('atSchoolSince', { date: day(t.days[0]!.date) })}</span>
          </p>
          <span role="img" aria-label={k('termSummary', { days: t.days.length, absent: t.absent.length, late: t.late.length })} className="mt-3 flex h-3 items-end gap-0.5">
            {t.days.map((d) => (
              <i
                key={d.date}
                className={
                  d.status === 'present' ? 'h-3 flex-1 rounded-[1px] bg-[rgb(var(--state-neutral-mark)/0.55)]' : d.status === 'late' ? 'h-3 flex-1 rounded-[1px] bg-state-warning-mark' : 'h-3 flex-1 rounded-[1px] bg-state-danger-mark'
                }
              />
            ))}
          </span>
        </section>
      }
      end={
        <>
          {t.absent.length > 0 && <RecordGroup heading={k('absent')}>{list(t.absent, (d) => d.note ?? (noReason.has(d.date) ? k('noReason') : k(d.status === 'excused' ? 'excused' : 'absentWord')))}</RecordGroup>}
          {t.late.length > 0 && <RecordGroup heading={k('late')}>{list(t.late, (d) => d.note ?? k('lateWord'))}</RecordGroup>}
          {!t.absent.length && !t.late.length && <Note>{k('noAbsences')}</Note>}
        </>
      }
    />
  )
}

function Grades({ student, data }: RecordSubPageProps) {
  const { k, fullDay, formatNumber } = useRecordFormat()
  const card = data.cards[data.cards.length - 1]
  const printCard = usePrintReportCard(card, student.schoolId)
  const leads = data.persona === 'admin' || data.persona === 'principal' || data.persona === 'vice-principal'
  if (data.cardsFailed) return <Note>{k('loadFailed')}</Note>
  if (!card) return <Note>{k('gradesNone')}</Note>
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
    {leads && printCard && (
      <button type="button" className={recordButton.plain} onClick={printCard}>
        <Printer aria-hidden="true" />
        {k('reportCard')}
      </button>
    )}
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
  const alert = data.alert ? (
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
      <RecordGroup aria-label={k('health')}>
        {said.length ? said.map(([key, value]) => <Fact key={key} label={k(key)} sub={value} />) : <Fact label={k('nothingRecorded')} />}
      </RecordGroup>
    </>
  )
}

function Details({ student, data }: RecordSubPageProps) {
  const { k, t, fullDay } = useRecordFormat()
  const hidden = (field: string) => (isOmitted(student, field) ? k('notShown') : undefined)
  const home = homeClassroom(student.classrooms)
  const current = student.currentEnrollment
  return (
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
      {all && <Fact label={t('programs.specialPrograms')} sub={said('specialPrograms', list(student.specialPrograms))} />}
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
