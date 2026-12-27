/**
 * The quick look beside the Students list (design v2 `students/list`): the
 * student, why the record needs looking at, the term's attendance and the
 * parent to call. A possible duplicate opens as the pair side by side instead,
 * where only what differs carries ink.
 */
import { Phone } from 'lucide-react'
import { Avatar, Button, QuickLookCard, SideAction, StatusWord } from '@edforge/ui'
import { useStudent } from '../../../hooks/useStudents'
import { useActiveSchoolId } from '../../../stores/app.store'
import { callablePhone, guardianToShow, markedElsewhere, statusGroup } from '../../../lib/school/students'
import { maskPhone, personaSees, type StudentsPersona } from '../../../lib/school/students-list'
import type { Absence } from '../../../lib/school/absent-today'
import { useGuardianReach } from '../../../hooks/useGuardianReach'
import { wordText } from './students-sheet'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { rowPhone } from './students-sheet'
import type { StudentPair, StudentRow } from './useStudentsList'

type Translate = (key: string, values?: Record<string, unknown>) => string

const H3 = 'm-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary'

export interface StudentQuickLookProps {
  row: StudentRow
  persona: StudentsPersona
  /** Today's absence, for those who read them. */
  absence?: Absence
  t: Translate
  formatNumber: (n: number) => string
  formatDay: (day: string) => string
  classOf: (row: StudentRow) => string
  onClose: () => void
  onOpenRecord: () => void
  recordHref: string
}

export function StudentQuickLook({ row, persona, absence, t, formatNumber, formatDay, classOf, onClose, onOpenRecord, recordHref }: StudentQuickLookProps) {
  const sees = personaSees(persona)
  const schoolId = useActiveSchoolId() ?? undefined
  const detail = useStudent({ studentId: row.id, schoolId })
  const s = detail.data ?? row.student
  const left = statusGroup(row.student.status) === 'left'
  const review = row.review.filter((r) => r !== 'duplicate')
  const guardian = guardianToShow(s.guardians)
  // The detail's number, else the row's when the row says whose it is (a teacher's detail read is refused).
  // None while under duplicate review.
  const own = row.pair ? undefined : callablePhone(guardian)
  const fromRow = own || guardian?.contactRestricted ? undefined : rowPhone(row)
  const listed = fromRow?.name ? fromRow : undefined
  // A number the server masked can't be dialled.
  const dial = own || (listed?.masked ? undefined : listed?.number)
  const person = listed ? { name: listed.name, phone: listed.masked ? undefined : listed.number } : guardian
  // The mark on a brother's or sister's record counts here too; only a reader who is offered a call needs the answer.
  const reach = useGuardianReach({ studentId: row.id, schoolId }, { enabled: sees.fullPhone && !!person })
  const may = person && sees.fullPhone ? reach(person) : 'allowed'
  const call = sees.fullPhone && may === 'allowed' ? dial : undefined
  const marked = may === 'restricted'
  const masked = call || may !== 'allowed' ? null : own ? maskPhone(own) : listed?.shown
  const who = listed
    ? { name: listed.name, relationship: listed.relationship }
    : guardian && { name: [guardian.firstName, guardian.lastName].filter(Boolean).join(' '), relationship: guardian.relationship }
  const rate = row.attendance?.rate
  const relation = who?.relationship ? t(`studentsList.ql.relation.${who.relationship}`) : null
  return (
    <QuickLookCard
      recordId={row.id}
      label={t('studentsList.ql.label')}
      face={<Avatar name={row.name} personId={row.id} personKind="student" decorative className="h-14 w-14 flex-none text-lg" />}
      title={row.name}
      sub={[classOf(row), row.student.studentNumber].filter(Boolean).join(' · ')}
      closeLabel={t('studentsList.ql.close')}
      onClose={onClose}
      record={{ label: t('studentsList.ql.openRecord'), href: recordHref, onOpen: onOpenRecord }}
    >
      <div className="flex flex-col gap-4">
        {(left || review.length > 0) && (
          <div className="flex flex-col gap-1.5">
            <span>{left ? <StatusWord tone="neutral" label={t('studentsList.left')} /> : <StatusWord tone="warning" label={t('studentsList.needsReview')} />}</span>
            {!left && review.map((r) => <p key={r} className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{t(`studentsList.reason.${r}`)}</p>)}
          </div>
        )}
        {rate !== null && rate !== undefined && (
          <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
            <b className="font-semibold text-text-primary">{t('studentsList.pct', { pct: formatNumber(Math.round(rate)) })}</b> {t('studentsList.ql.presentTerm')}
          </p>
        )}
        {who && (
          <div className="flex flex-col gap-1">
            <h3 className={H3}>{t('studentsList.col.parent')}</h3>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-phone-footnote leading-4.5">
                <b className="font-semibold text-text-primary">{who.name}</b>
                {(relation || dial || masked) && (
                  <>
                    <br />
                    <span className="text-text-secondary">{[relation, masked].filter(Boolean).join(' · ')}</span>
                  </>
                )}
                {guardian && (guardian.contactRestricted || marked) && <GuardianContactMarker guardian={{ ...guardian, contactRestricted: true }} className="ml-1.5" />}
                {guardian && !marked && markedElsewhere(guardian) && <GuardianContactMarker guardian={guardian} className="ml-1.5" />}
                {may === 'unchecked' && <span className="block text-text-secondary">{t('studentRecord.askOffice')}</span>}
              </span>
              {call && (
                <SideAction icon={<Phone className="h-4 w-4" aria-hidden="true" />} href={`tel:${call.replace(/[^\d+]/g, '')}`}>
                  {t('studentsList.ql.call')}
                </SideAction>
              )}
            </div>
          </div>
        )}
        {absence && !absence.late && (
          <div className="flex flex-col gap-1">
            <h3 className={H3}>{t('studentsList.ql.recent')}</h3>
            <p className="m-0 text-phone-footnote leading-4.5">
              {t('studentsList.ql.absentToday')} · {wordText(absence, t, formatDay)}
            </p>
          </div>
        )}
      </div>
    </QuickLookCard>
  )
}

export interface DuplicateQuickLookProps {
  pair: StudentPair
  t: Translate
  gradeOf: (grade: string) => string
  /** "May 14, 2013". */
  formatBirth: (day: string) => string
  onClose: () => void
  /** Opens the merge preview with the kept record chosen; absent for a reader who can't merge. */
  onMerge?: () => void
}

/** "Is this the same student?": the kept record beside the new one. */
export function DuplicateQuickLook({ pair, t, gradeOf, formatBirth, onClose, onMerge }: DuplicateQuickLookProps) {
  const kept = pair.students.find((s) => s.studentId === pair.keptId) ?? pair.students[0]
  const other = pair.students.find((s) => s.studentId !== kept.studentId) ?? pair.students[1]
  const name = (s: typeof kept) => [s.firstName, s.lastName].filter(Boolean).join(' ')
  const lines: [string, string, string][] = [
    [t('studentsList.dup.name'), name(kept), name(other)],
    [t('studentsList.dup.id'), kept.studentNumber ?? '—', other.studentNumber ?? '—'],
    [t('studentsList.col.class'), gradeOf(kept.currentGradeLevel), gradeOf(other.currentGradeLevel)],
    [t('studentsList.dup.born'), formatBirth(kept.dateOfBirth), formatBirth(other.dateOfBirth)],
  ]
  const why = pair.reasons.map((r) => t(`studentsList.dup.reason.${r}`))
  return (
    <QuickLookCard recordId={pair.key} label={t('studentsList.ql.label')} title={t('studentsList.dup.title')} sub={why.join(' · ')} closeLabel={t('studentsList.ql.close')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-2 pb-1">
            <span className="w-24 flex-none" />
            <span className={`${H3} flex-1`}>{t('studentsList.dup.kept')}</span>
            <span className={`${H3} flex-1`}>{t('studentsList.dup.new')}</span>
          </div>
          {lines.map(([label, a, b]) => (
            <div key={label} className="flex min-h-11 items-center gap-2 border-t-[0.5px] border-separator text-phone-footnote leading-4.5">
              <span className="w-24 flex-none text-text-secondary">{label}</span>
              <span className="min-w-0 flex-1 text-text-primary">{a}</span>
              <span className={a === b ? 'min-w-0 flex-1 text-text-primary' : 'min-w-0 flex-1 font-semibold text-state-warning-fg'}>{b}</span>
            </div>
          ))}
        </div>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{t('studentsList.dup.body', { id: kept.studentNumber ?? name(kept) })}</p>
        {onMerge && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onMerge}>
              {t('studentsList.dup.merge', { id: kept.studentNumber ?? name(kept) })}
            </Button>
          </div>
        )}
      </div>
    </QuickLookCard>
  )
}
