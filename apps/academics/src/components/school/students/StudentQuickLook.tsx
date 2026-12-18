import { Phone } from 'lucide-react'
import { Avatar, QuickLookCard, QuickLookFacts, Quiet, SideAction } from '@edforge/ui'
import { useStudent } from '../../../hooks/useStudents'
import { statusGroup } from '../../../lib/school/students'
import { personaSees, type StudentsPersona } from '../../../lib/school/students-list'
import type { StudentRow } from './useStudentsList'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface StudentQuickLookProps {
  row: StudentRow
  persona: StudentsPersona
  t: Translate
  formatNumber: (n: number) => string
  classOf: (row: StudentRow) => string
  onClose: () => void
  onOpenRecord: () => void
  recordHref: string
  onMerge?: () => void
  accountHref?: string
}

const tail = (phone: string | undefined) => {
  const d = (phone ?? '').replace(/\D/g, '')
  return d.length >= 7 ? d.slice(-3) : null
}

export function StudentQuickLook({ row, persona, t, formatNumber, classOf, onClose, onOpenRecord, recordHref, onMerge, accountHref }: StudentQuickLookProps) {
  const sees = personaSees(persona)
  const detail = useStudent({ studentId: row.id, enabled: sees.guardian || persona === 'nurse' })
  const s = detail.data ?? row.student
  const left = statusGroup(row.student.status) === 'left'
  const guardian = s.guardians?.find((g) => g.isPrimary) ?? s.guardians?.[0]
  const phone = guardian?.phone
  const shownTail = tail(phone)
  const emergency = s.emergencyContacts?.[0]
  const att = row.attendance
  const facts = [
    ...(sees.attendance
      ? [
          {
            term: t('studentsList.ql.attendance'),
            value:
              att?.rate === null || att?.rate === undefined ? (
                <Quiet>{t('studentsList.ql.noMarks')}</Quiet>
              ) : (
                <>
                  <b className="font-semibold tabular-nums">{t('studentsList.pct', { pct: formatNumber(Math.round(att.rate)) })}</b> {t('studentsList.ql.presentTerm')}
                  <br />
                  <Quiet>{t('studentsList.ql.missed', { count: att.missed, n: formatNumber(att.missed) })}</Quiet>
                </>
              ),
          },
        ]
      : []),
    { term: t('studentsList.col.class'), value: classOf(row) },
    ...(sees.guardian && guardian
      ? [
          {
            term: t('studentsList.col.guardian'),
            value: (
              <>
                {[guardian.firstName, guardian.lastName].filter(Boolean).join(' ')}
                {shownTail && (
                  <>
                    <br />
                    <Quiet>{t('studentsList.ql.mobile', { tail: shownTail })}</Quiet>
                  </>
                )}
              </>
            ),
          },
        ]
      : []),
    ...(persona === 'nurse'
      ? [{ term: t('studentsList.col.emergency'), value: emergency ? emergency.name : <Quiet>{t('studentsList.noEmergency')}</Quiet> }]
      : []),
  ]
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
      actions={
        <>
          {sees.guardian && phone && shownTail && (
            <SideAction icon={<Phone className="h-4 w-4" aria-hidden="true" />} href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
              {t('studentsList.ql.call')}
            </SideAction>
          )}
          {onMerge && row.review.includes('duplicate') && <SideAction onPress={onMerge}>{t('studentsList.ql.checkDuplicate')}</SideAction>}
          {accountHref && <SideAction href={accountHref}>{t('studentsList.account')}</SideAction>}
        </>
      }
    >
      {(left || row.review.length > 0) && (
        <div className="mb-4 rounded-xl bg-state-warning-bg px-3 py-2.5 text-sm text-state-warning-fg">
          <b className="font-semibold">{left ? t('studentsList.ql.left') : t('studentsList.needsReview')}</b>
          {!left && (
            <ul className="m-0 mt-1 list-none p-0 text-phone-footnote leading-4.5">
              {row.review.map((r) => (
                <li key={r}>{t(`studentsList.reason.${r}`)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <QuickLookFacts facts={facts} />
    </QuickLookCard>
  )
}
