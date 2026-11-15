/**
 * Who is paying, once picked: the student (grade, student number) or their
 * family (siblings, primary contact), with a link to the account and a way
 * to pick someone else.
 */

import { Link } from '@tanstack/react-router'
import { ArrowRight, Search } from 'lucide-react'
import { Avatar, Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { SelectedStudent } from '../StudentSearchInput'
import { avatarUrl } from '@edforge/ui/avatar'

interface PayerStripProps {
  student: SelectedStudent
  /** Family payments: the family the student belongs to, once resolved. */
  family?: { name: string; primaryContact: { name: string } } | null
  /** Family payments: the children with something owed. */
  familyStudents?: ReadonlyArray<{ studentId: string; studentName: string }>
  onChange: () => void
}

function Dot() {
  return <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
}

export function PayerStrip({ student, family, familyStudents = [], onChange }: PayerStripProps) {
  const { t } = useTranslation('payments')

  return (
    <section
      aria-label={t('recordPayment.payer.region')}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3.5"
    >
      {family ? (
        <span className="flex flex-none">
          {(familyStudents.length > 0 ? familyStudents : [student]).slice(0, 3).map((s, i) => (
            <Avatar
              key={s.studentId}
              name={s.studentName}
              src={avatarUrl('student', s.studentId)}
              size="md"
              className={i > 0 ? '-ml-3 ring-2 ring-[rgb(var(--background-primary))]' : 'ring-2 ring-[rgb(var(--background-primary))]'}
            />
          ))}
        </span>
      ) : (
        <Avatar name={student.studentName} src={avatarUrl('student', student.studentId)} size="md" className="flex-none" />
      )}

      <div className="min-w-48 flex-1">
        <p className="text-base font-semibold text-[rgb(var(--text-primary))]">
          {family ? family.name : student.studentName}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-tertiary))]">
          {family ? (
            <>
              {familyStudents.length > 0 && (
                <>
                  <span>{t('recordPayment.payer.familyStudents', { count: familyStudents.length })}</span>
                  <Dot />
                </>
              )}
              <span>{t('recordPayment.family.primaryContact', { name: family.primaryContact.name })}</span>
              <Dot />
              <span>{t('recordPayment.payer.foundThrough', { name: student.studentName })}</span>
            </>
          ) : (
            <>
              {student.currentGradeLevel && (
                <span>{t('recordPayment.payer.grade', { grade: student.currentGradeLevel })}</span>
              )}
              {student.currentGradeLevel && student.studentNumber && <Dot />}
              {student.studentNumber && <span className="font-mono text-xs">{student.studentNumber}</span>}
            </>
          )}
        </p>
      </div>

      <Link
        to="/accounts/$studentId"
        params={{ studentId: student.studentId }}
        search={{ studentName: student.studentName }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--state-success-fg))] hover:underline"
      >
        {t('recordPayment.payer.viewAccount')}
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
      <Button variant="outline" size="sm" onClick={onChange}>
        <Search className="mr-1.5 h-3.5 w-3.5" />
        {t('recordPayment.payer.change')}
      </Button>
    </section>
  )
}
