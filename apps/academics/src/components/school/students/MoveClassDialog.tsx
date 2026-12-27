import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmSheet, cn, focusRing } from '@edforge/ui'
import { useMoveSectionStudent } from '../../../hooks/useSections'
import type { ClassSection } from '../../../lib/school/students-list'
import type { StudentRow } from './useStudentsList'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface MoveClassDialogProps {
  rows: readonly StudentRow[]
  schoolId: string
  sections: ReadonlyMap<string, ClassSection>
  t: Translate
  formatNumber: (n: number) => string
  nameOf: (section: ClassSection) => string
  onClose: () => void
}

export function MoveClassDialog({ rows, schoolId, sections, t, formatNumber, nameOf, onClose }: MoveClassDialogProps) {
  const grade = rows[0]?.grade ?? ''
  const targets = useMemo(
    () => [...sections.values()].filter((s) => s.grade === grade && s.register).sort((a, b) => a.letter.localeCompare(b.letter)),
    [sections, grade],
  )
  const [to, setTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(0)
  const move = useMoveSectionStudent()
  const movable = rows.filter((r) => r.section && r.section.sectionId !== to)
  const unplaced = rows.filter((r) => !r.section).length

  const run = async () => {
    if (!to) return
    setBusy(true)
    let bad = 0
    for (const r of movable) {
      try {
        await move.mutateAsync({ fromSectionId: r.section!.sectionId, studentId: r.id, schoolId, body: { toSectionId: to } })
      } catch {
        bad++
      }
    }
    setBusy(false)
    const target = sections.get(to)
    if (bad > 0) {
      setFailed(bad)
      return
    }
    toast.success(t('studentsList.move.done', { count: movable.length, n: formatNumber(movable.length), class: target ? nameOf(target) : '' }))
    onClose()
  }

  return (
    <ConfirmSheet
      open
      title={t('studentsList.move.title', { count: rows.length, n: formatNumber(rows.length) })}
      body={
        <div className="flex flex-col gap-3">
          <span>{t('studentsList.move.body')}</span>
          {targets.length === 0 ? (
            <span className="text-text-secondary">{t('studentsList.move.noTargets')}</span>
          ) : (
            <div role="radiogroup" aria-label={t('studentsList.move.pick')} className="grid grid-cols-2 gap-2">
              {targets.map((s) => (
                <button
                  key={s.sectionId}
                  type="button"
                  role="radio"
                  aria-checked={to === s.sectionId}
                  onClick={() => setTo(s.sectionId)}
                  className={cn(
                    'flex min-h-11 flex-col items-start rounded-xl px-3 py-2 text-start text-sm',
                    focusRing,
                    to === s.sectionId ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary text-text-primary',
                  )}
                >
                  <b className="font-semibold">{nameOf(s)}</b>
                  {s.capacity !== undefined && s.enrolled !== undefined && (
                    <span className="text-phone-footnote tabular-nums text-text-secondary">{t('studentsList.move.seats', { enrolled: formatNumber(s.enrolled), capacity: formatNumber(s.capacity) })}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          {unplaced > 0 && <span className="text-phone-footnote text-text-secondary">{t('studentsList.move.unplaced', { count: unplaced, n: formatNumber(unplaced) })}</span>}
        </div>
      }
      error={failed > 0 ? t('studentsList.move.failed', { count: failed, n: formatNumber(failed) }) : undefined}
      confirmLabel={to && sections.get(to) ? t('studentsList.move.confirm', { class: nameOf(sections.get(to)!) }) : t('studentsList.bulk.move')}
      cancelLabel={t('studentsList.cancel')}
      confirmDisabled={!to || movable.length === 0}
      busy={busy}
      onConfirm={() => void run()}
      onCancel={onClose}
    />
  )
}
