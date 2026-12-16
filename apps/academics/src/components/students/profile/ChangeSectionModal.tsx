/**
 * ChangeSectionModal — put a student in one section ("B") in every subject
 * classroom at once, from the student profile. Each classroom is moved to its
 * sibling of the same course and grade in the chosen section, one request per
 * classroom (POST /academics/sections/:id/students/:studentId/move); a
 * classroom with no sibling, a full or a closed one stays as it is and is said so.
 */
import { useEffect, useMemo, useState } from 'react'
import { Loader2, Shuffle } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Modal, ModalFooter, Button, Select } from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { sectionKeys, useAllSchoolSections, useMoveSectionStudent, useStudentSections } from '../../../hooks/useSections'
import { useAcademicsI18n } from '../../../lib/i18n'
import { rosterRefusal } from '../../../lib/roster-errors'
import {
  currentLetter,
  lettersOf,
  planSectionChange,
  targetLetters,
  type SectionRef,
  type SectionStep,
} from '../../../lib/school/student-section'

export interface ChangeSectionModalProps {
  open: boolean
  onClose: () => void
  student: StudentProfileResponseDto
}

const nameOf = (s: SectionRef) => s.sectionName?.trim() || s.sectionNumber

export function ChangeSectionModal({ open, onClose, student }: ChangeSectionModalProps) {
  const { t } = useAcademicsI18n()
  const queryClient = useQueryClient()
  const schoolId = useActiveSchoolId() || ''
  const yearId = student.currentEnrollment?.academicYearId ?? ''
  const move = useMoveSectionStudent()
  const [letter, setLetter] = useState('')
  const [working, setWorking] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  useEffect(() => {
    if (open) {
      setLetter('')
      setProblems([])
    }
  }, [open])

  const own = useStudentSections({ studentId: student.studentId, schoolId, academicYearId: yearId, enabled: open })
  const school = useAllSchoolSections(schoolId, open ? yearId : undefined)
  const byId = useMemo(() => new Map(school.sections.map((s) => [s.sectionId, s as SectionRef])), [school.sections])
  const mine = useMemo(
    () => (own.data ?? []).map((m) => byId.get(m.sectionId)).filter((s): s is SectionRef => !!s),
    [own.data, byId],
  )
  const all = school.sections as SectionRef[]
  const now = currentLetter(mine)
  const held = useMemo(() => lettersOf(mine), [mine])
  const split = held.length > 1
  // A split student may be gathered into any section, their main one included.
  const letters = useMemo(() => targetLetters(mine, all).filter((l) => split || l !== now), [mine, all, now, split])
  const plan = useMemo(() => (letter ? planSectionChange(mine, all, letter) : []), [mine, all, letter])
  const moves = plan.filter((s): s is Extract<SectionStep, { kind: 'move' }> => s.kind === 'move')
  const partial = moves.length > 0 && plan.some((s) => s.kind !== 'move' && s.kind !== 'same')
  // A subject already in the section needs no move, so it is not counted.
  const toMove = plan.filter((s) => s.kind !== 'same').length
  const loading = own.isLoading || school.isLoading

  const line = (s: SectionStep): string => {
    const course = s.from.courseName ?? s.from.sectionNumber
    const from = nameOf(s.from)
    switch (s.kind) {
      case 'move': return t('studentProfile.section.change.move', { course, from, to: nameOf(s.to) })
      case 'same': return t('studentProfile.section.change.same', { course, name: from })
      case 'missing': return t('studentProfile.section.change.missing', { course, letter, from })
      case 'ambiguous': return t('studentProfile.section.change.ambiguous', { course, letter, from })
      case 'full': return t('studentProfile.section.change.full', { course, to: nameOf(s.to), from })
    }
  }

  const apply = async () => {
    setWorking(true)
    setProblems([])
    const refused: string[] = []
    let done = 0
    for (const step of moves) {
      try {
        await move.mutateAsync({
          fromSectionId: step.from.sectionId,
          studentId: student.studentId,
          schoolId,
          body: { toSectionId: step.to.sectionId, reason: t('studentProfile.section.change.reason') },
        })
        done++
      } catch (err) {
        const r = rosterRefusal(err, t)
        if (r.alreadyIn) done++
        else refused.push(t('studentProfile.section.change.refused', { course: step.from.courseName ?? nameOf(step.from), reason: r.message || t('studentProfile.section.change.failed') }))
      }
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['students'] }),
      queryClient.invalidateQueries({ queryKey: sectionKeys.all }),
    ])
    setWorking(false)
    if (refused.length === 0) {
      toast.success(t('studentProfile.section.change.done', { student: student.fullName, done, total: moves.length }))
      onClose()
    } else {
      setProblems(refused)
    }
  }

  return (
    <Modal presentation="panel" open={open} onClose={onClose} title={t('studentProfile.section.change.title')} description={t('studentProfile.section.change.description', { student: student.fullName })} size="md">
      <div className="space-y-4">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        ) : mine.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('studentProfile.section.change.noClassrooms', { student: student.fullName })}</p>
        ) : (
          <>
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {split
                ? t('studentProfile.section.change.split', { letters: held.join(', ') })
                : now ? t('studentProfile.section.change.now', { letter: now }) : t('studentProfile.section.change.noSection')}
            </p>
            {letters.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('studentProfile.section.change.noTargets')}</p>
            ) : (
              <Select
                controlId="targetSection"
                label={t('studentProfile.section.change.target')}
                value={letter}
                onChange={(v) => { setLetter(v ?? ''); setProblems([]) }}
                disabled={working}
                required
                placeholder={t('studentProfile.section.change.targetPlaceholder')}
                options={letters.map((l) => ({ value: l, label: l }))}
              />
            )}
            {plan.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('studentProfile.section.change.plan')}</p>
                <ul className="space-y-1 text-sm">
                  {plan.map((s) => (
                    <li key={s.from.sectionId} className={s.kind === 'move' || s.kind === 'same' ? '' : 'text-[rgb(var(--state-warning-fg))]'}>{line(s)}</li>
                  ))}
                </ul>
              </div>
            )}
            {partial && (
              <p role="status" className="text-sm text-[rgb(var(--state-warning-fg))]">
                {t('studentProfile.section.change.partialWarning', { done: moves.length, total: toMove })}
              </p>
            )}
            {problems.length > 0 && (
              <ul role="alert" className="space-y-1 text-sm text-[rgb(var(--state-danger-fg))]">
                {problems.map((p) => <li key={p}>{p}</li>)}
              </ul>
            )}
          </>
        )}
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={working}>{t('actions.cancel')}</Button>
        <Button type="button" onClick={apply} disabled={working || moves.length === 0} className="min-w-32">
          {working ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t('studentProfile.section.change.working')}</>) : (<><Shuffle className="mr-2 h-4 w-4" />{partial ? t('studentProfile.section.change.applyPartial', { done: moves.length, total: toMove }) : t('studentProfile.section.change.apply')}</>)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
