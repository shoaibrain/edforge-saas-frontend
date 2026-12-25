/**
 * Classes, To fix (design v2 `classes/list`, fix-move and fix-confirm): one
 * question names the student and what changes before anything is written. A
 * mismatch has two answers: the enrollment is wrong, so it takes the class's
 * grade, or the class is wrong, so the student moves to one in the enrolled
 * grade. Each is one server write, so a failure never leaves half of it done.
 */
import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { ConfirmSheet } from '@edforge/ui'
import { sectionKeys } from '../../../hooks/useSections'
import { sectionRuleKeys } from '../../../hooks/useSectionRules'
import { useAcademicsI18n } from '../../../lib/i18n'
import { correctStudentGrade, moveStudentToClass } from '../../../services/academics.service'
import { gradeWord, type ClassRow } from './classes-model'
import type { GradeMismatch } from './useClasses'

export type ClassFix = { kind: 'grade' | 'move'; row: ClassRow; mismatch: GradeMismatch }

export interface ClassFixDialogProps {
  fix: ClassFix
  /** The classes of the student's enrolled grade. */
  targets: readonly ClassRow[]
  schoolId: string
  yearId: string
  today: string
  num: (n: number) => string
  digits: (s: string) => string
  onDone: () => void
  onClose: () => void
}

function dayAfter(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function ClassFixDialog({ fix, targets, schoolId, yearId, today, num, digits, onDone, onClose }: ClassFixDialogProps) {
  const { t } = useAcademicsI18n()
  const client = useQueryClient()
  const { kind, row, mismatch } = fix
  const name = mismatch.name
  const enrolled = gradeWord(mismatch.enrolledGrade, t, digits)
  const own = gradeWord(row.grade, t, digits)
  const [picked, setPicked] = useState<string | null>(null)
  const target = targets.find((c) => c.id === picked) ?? targets[0]
  // One id per thing asked, so asking again after a lost answer changes nothing.
  const ids = useRef(new Map<string, string>())
  const requestId = (asked: string) => {
    const id = ids.current.get(asked) ?? crypto.randomUUID()
    ids.current.set(asked, id)
    return id
  }

  const write = useMutation({
    mutationFn: () =>
      kind === 'grade'
        ? correctStudentGrade(schoolId, mismatch.studentId, { academicYearId: yearId, gradeLevel: row.grade, expectedGradeLevel: mismatch.enrolledGrade, requestId: requestId(row.grade) })
        : moveStudentToClass(schoolId, mismatch.studentId, { academicYearId: yearId, fromSectionId: row.id, toSectionId: target!.id, effectiveDate: dayAfter(today), requestId: requestId(target!.id) }),
    onSuccess: () => {
      toast.success(kind === 'grade' ? t('classes.fix.gradeDone', { name, grade: own }) : t('classes.fix.moveDone', { name, class: target!.name }))
      onDone()
    },
    onSettled: () =>
      Promise.all([sectionRuleKeys.all, sectionKeys.all, ['students']].map((queryKey) => client.invalidateQueries({ queryKey }))),
  })

  const failure = write.error ? readApiError(write.error) : null
  const refused = failure?.status !== undefined && failure.status < 500
  const error = !failure ? undefined : kind === 'grade' && failure.status === 409 ? t('classes.fix.stale') : refused ? t('classes.fix.refused') : t('classes.fix.unsure')

  return (
    <ConfirmSheet
      open
      presentation="auto"
      title={kind === 'grade' ? t('classes.fix.gradeTitle', { name, grade: own }) : t('classes.fix.moveTitle', { name, grade: enrolled })}
      body={
        kind === 'grade' ? (
          t('classes.fix.gradeBody', { grade: own, class: row.name })
        ) : (
          <div className="flex flex-col gap-3">
            <span>{t('classes.fix.moveBody', { name, own, grade: enrolled })}</span>
            <div role="radiogroup" aria-label={t('classes.fix.pick', { grade: enrolled })} className="overflow-hidden rounded-xl bg-background-tertiary text-start">
              {targets.map((c) => (
                <label key={c.id} className="flex min-h-[52px] cursor-pointer items-center gap-3 border-t border-border-secondary px-4 py-2 first:border-t-0">
                  <input type="radio" name="class-fix-target" checked={c.id === target?.id} onChange={() => setPicked(c.id)} disabled={write.isPending} className="m-0 h-4.5 w-4.5 flex-none accent-tint" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-text-primary">{c.name}</span>
                    <span className="block text-phone-footnote tabular-nums text-text-secondary">
                      {[
                        c.teacherName,
                        c.capacity ? t('classes.fix.seats', { students: num(c.students), capacity: num(c.capacity) }) : t('classes.fix.students', { count: c.students, value: num(c.students) }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )
      }
      error={error}
      confirmLabel={kind === 'grade' ? t('classes.fix.gradeConfirm', { grade: own }) : t('classes.fix.moveConfirm', { class: target?.name ?? '' })}
      busy={write.isPending}
      onConfirm={() => write.mutate()}
      onCancel={onClose}
    />
  )
}
