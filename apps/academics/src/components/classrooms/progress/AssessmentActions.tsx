/**
 * The ⋯ menu on an assessment column of the Marks table: Edit (rename it or
 * change its points) and Delete (it and its marks, after a confirm). Both
 * change every student's grade in the classroom term and are audited.
 * Classwork columns take their name and points from the classwork item, so
 * they get no menu.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter, cn } from '@edforge/ui'
import { useDeleteAssessment, useUpdateAssessment } from '../../../hooks/useGrades'
import { gradeRefusal } from '../../../lib/grade-refusals'
import type { ProgressColumn } from '../../../lib/progress'
import type { AssessmentChangeResult, AssessmentRef } from '../../../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

const MAX_POINTS = 10000
const ITEM = 'flex h-9 items-center gap-2 rounded-lg px-2.5 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))]'

export interface AssessmentMenuProps {
  column: ProgressColumn
  at: AssessmentRef
  /** Students with a saved mark, missing or excused on it. */
  marked: number
  nameOf: (studentId: string) => string
  t: Translate
}

export function AssessmentMenu({ column, at, marked, nameOf, t }: AssessmentMenuProps) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  return (
    <>
      <Menu as="div" className="relative">
        <MenuButton
          aria-label={t('classrooms.progress.assessment.actions', { name: column.name })}
          className="grid h-6 w-6 place-items-center rounded-md text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </MenuButton>
        <MenuItems anchor="bottom end" className="z-50 mt-1 flex min-w-48 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none">
          <MenuItem>
            <button type="button" onClick={() => setOpen('edit')} className={cn(ITEM, 'text-[rgb(var(--text-primary))]')}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t('classrooms.progress.assessment.edit')}
            </button>
          </MenuItem>
          <MenuItem>
            <button type="button" onClick={() => setOpen('delete')} className={cn(ITEM, 'text-[rgb(var(--state-danger-fg))]')}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t('classrooms.progress.assessment.delete')}
            </button>
          </MenuItem>
        </MenuItems>
      </Menu>
      {open === 'edit' && <EditAssessmentDialog column={column} at={at} nameOf={nameOf} t={t} onClose={() => setOpen(null)} />}
      {open === 'delete' && <DeleteAssessmentDialog column={column} at={at} marked={marked} nameOf={nameOf} t={t} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Toasts the outcome; students whose grade changed meanwhile are named. */
function announce(res: AssessmentChangeResult, done: string, nameOf: (id: string) => string, t: Translate) {
  if (res.errors.length === 0) {
    toast.success(done)
    return
  }
  toast.warning(t('classrooms.progress.assessment.some', { count: res.changed }), {
    description: t('classrooms.progress.assessment.failed', { names: res.errors.map((e) => nameOf(e.studentId)).join(', ') }),
  })
}

function EditAssessmentDialog({ column, at, nameOf, t, onClose }: Omit<AssessmentMenuProps, 'marked'> & { onClose: () => void }) {
  const update = useUpdateAssessment()
  const [name, setName] = useState(column.name)
  const [points, setPoints] = useState(String(column.possible))
  const [tried, setTried] = useState(false)
  const [refusal, setRefusal] = useState<{ text: string; points: boolean } | null>(null)
  const max = Number(points)
  const nameError = tried && !name.trim() ? t('classrooms.progress.marksStep.nameRequired') : undefined
  const pointsError = tried && !(max > 0 && max <= MAX_POINTS) ? t('classrooms.progress.assessment.pointsInvalid', { max: MAX_POINTS }) : refusal?.points ? refusal.text : undefined

  const submit = () => {
    setTried(true)
    setRefusal(null)
    if (!name.trim() || !(max > 0 && max <= MAX_POINTS)) return
    const changes = {
      ...(name.trim() !== column.name ? { assignmentName: name.trim() } : {}),
      ...(max !== column.possible ? { possiblePoints: max } : {}),
    }
    if (Object.keys(changes).length === 0) {
      onClose()
      return
    }
    update.mutate(
      { assignmentId: column.id, data: { ...at, ...changes } },
      {
        onSuccess: (res) => {
          announce(res, t('classrooms.progress.assessment.saved', { name: name.trim() }), nameOf, t)
          onClose()
        },
        onError: (err) => {
          const refused = gradeRefusal(err, t, nameOf)
          if (refused.reload) {
            toast.error(refused.text)
            onClose()
            return
          }
          setRefusal({ text: refused.text, points: refused.code === 'ASSESSMENT_POINTS_BELOW_MARK' })
        },
      },
    )
  }

  return (
    <Modal presentation="panel" open onClose={() => !update.isPending && onClose()} title={t('classrooms.progress.assessment.editTitle', { name: column.name })} description={t('classrooms.progress.assessment.editBody')} size="md">
      <div className="flex flex-col gap-3">
        <div className="flex gap-3">
          <Field required label={t('classrooms.progress.marksStep.name')} error={nameError} className="min-w-0 flex-1">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} invalid={!!nameError} />
          </Field>
          <Field required label={t('classrooms.progress.marksStep.outOf')} error={pointsError} className="w-28">
            <Input value={points} onChange={(e) => setPoints(e.target.value)} inputMode="decimal" invalid={!!pointsError} />
          </Field>
        </div>
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.assessment.pointsHelp')}</p>
        {refusal && !refusal.points && <InlineAlert variant="danger">{refusal.text}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={update.isPending}>{t('classrooms.actions.cancel')}</Button>
        <Button onClick={submit} isLoading={update.isPending}>{t('classrooms.progress.assessment.save')}</Button>
      </ModalFooter>
    </Modal>
  )
}

function DeleteAssessmentDialog({ column, at, marked, nameOf, t, onClose }: AssessmentMenuProps & { onClose: () => void }) {
  const remove = useDeleteAssessment()
  const [refusal, setRefusal] = useState<string | null>(null)

  const submit = () => {
    setRefusal(null)
    remove.mutate(
      { assignmentId: column.id, ref: at },
      {
        onSuccess: (res) => {
          announce(res, t('classrooms.progress.assessment.deleted', { name: column.name }), nameOf, t)
          onClose()
        },
        onError: (err) => {
          const refused = gradeRefusal(err, t, nameOf)
          if (refused.reload) {
            toast.error(refused.text)
            onClose()
            return
          }
          setRefusal(refused.text)
        },
      },
    )
  }

  return (
    <Modal presentation="auto"
      open
      onClose={() => !remove.isPending && onClose()}
      title={t('classrooms.progress.assessment.deleteTitle', { name: column.name })}
      description={t('classrooms.progress.assessment.deleteBody', { count: marked })}
      size="md"
    >
      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={remove.isPending}>{t('classrooms.actions.cancel')}</Button>
        <Button variant="danger" onClick={submit} isLoading={remove.isPending}>{t('classrooms.progress.assessment.deleteGo')}</Button>
      </ModalFooter>
    </Modal>
  )
}
