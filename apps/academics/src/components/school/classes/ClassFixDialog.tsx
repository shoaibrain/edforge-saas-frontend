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
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolDate } from '@edforge/date-utils'
import { AskDialog, RadioGroup } from '@edforge/ui'
import { sectionKeys } from '../../../hooks/useSections'
import { sectionRuleKeys } from '../../../hooks/useSectionRules'
import { useAcademicsI18n } from '../../../lib/i18n'
import { correctStudentGrade, moveStudentToClass } from '../../../services/class-fix.service'
import { gradeWord, type ClassRow } from './classes-model'
import type { GradeMismatch } from './useClasses'

export type ClassFix = { kind: 'grade' | 'move'; row: ClassRow; mismatch: GradeMismatch }

export interface ClassFixDialogProps {
  fix: ClassFix
  /** The classes of the student's enrolled grade. */
  targets: readonly ClassRow[]
  schoolId: string
  yearId: string
  num: (n: number) => string
  digits: (s: string) => string
  onDone: () => void
  onClose: () => void
}

/** The server's refusals that have something to say beyond "that couldn't be done". */
const REFUSALS: Record<string, string> = {
  GRADE_CHANGED: 'stale',
  CLASS_FIX_CHANGED: 'stale',
  CLASS_MOVE_NOT_IN_CLASS: 'stale',
  SECTION_AT_CAPACITY: 'full',
  SECTION_STUDENT_CLASH: 'clash',
  SECTION_COURSE_ALREADY_TAKEN: 'taken',
  SECTION_BEGIN_DATE_INVALID: 'was',
}

export function ClassFixDialog({ fix, targets, schoolId, yearId, num, digits, onDone, onClose }: ClassFixDialogProps) {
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
    mutationFn: async (): Promise<{ effectiveDate: string } | void> =>
      kind === 'grade'
        ? correctStudentGrade(schoolId, mismatch.studentId, { academicYearId: yearId, gradeLevel: row.grade, expectedGradeLevel: mismatch.enrolledGrade, requestId: requestId(row.grade) })
        : moveStudentToClass(schoolId, mismatch.studentId, { academicYearId: yearId, fromSectionId: row.id, toSectionId: target!.id, requestId: requestId(target!.id) }),
    onSuccess: (moved) => {
      toast.success(
        moved
          ? t('classes.fix.moveDone', { name, class: target!.name, date: formatSchoolDate(moved.effectiveDate, 'medium', { calendar: getSchoolContext().resolvedSettings?.calendarSystem }) })
          : t('classes.fix.gradeDone', { name, grade: own }),
      )
      onDone()
    },
    onSettled: () =>
      Promise.all([sectionRuleKeys.all, sectionKeys.all, ['students']].map((queryKey) => client.invalidateQueries({ queryKey }))),
  })

  // A 4xx changed nothing; anything else may have gone through, and asking again is safe.
  const failure = write.error ? readApiError(write.error) : null
  const refused = failure?.status !== undefined && failure.status < 500
  const reason = refused ? (REFUSALS[failure.code ?? ''] ?? 'refused') : 'unsure'
  const error = failure ? t(`classes.fix.${reason}`, { name, class: target?.name ?? '' }) : undefined

  return (
    <AskDialog
      open
      title={kind === 'grade' ? t('classes.fix.gradeTitle', { name, grade: own }) : t('classes.fix.moveTitle', { name, grade: enrolled })}
      body={kind === 'grade' ? t('classes.fix.gradeBody', { grade: own, class: row.name }) : t('classes.fix.moveBody', { name, own, grade: enrolled })}
      error={error}
      confirmLabel={kind === 'grade' ? t('classes.fix.gradeConfirm', { grade: own }) : t('classes.fix.moveConfirm', { class: target?.name ?? '' })}
      busy={write.isPending}
      onConfirm={() => write.mutate()}
      onCancel={onClose}
    >
      {kind === 'move' && (
        <RadioGroup
          aria-label={t('classes.fix.pick', { grade: enrolled })}
          className="gap-0 [&>label]:min-h-14 [&>label]:items-center [&>label]:border-t-[0.5px] [&>label]:border-separator [&>label]:px-4 [&>label]:py-2 [&>label:first-child]:border-t-0"
          value={target?.id}
          onChange={setPicked}
          disabled={write.isPending}
          options={targets.map((c) => ({
            value: c.id,
            label: (
              <>
                <span className="block text-phone-subhead font-semibold leading-5">{c.name}</span>
                <span className="block text-phone-footnote font-normal leading-4.5 tabular-nums text-text-secondary">
                  {[c.teacherName, c.capacity ? t('classes.fix.seats', { students: num(c.students), capacity: num(c.capacity) }) : t('classes.fix.students', { count: c.students, value: num(c.students) })]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </>
            ),
          }))}
        />
      )}
    </AskDialog>
  )
}
