/**
 * RollNumbersWorkspace — the People tab's roll-number page (?mode=rolls),
 * shown only while `acadRollNumbers` is on: every student of the classroom
 * with their roll number, editable in place, "Number by name", a check for
 * numbers given twice, and Save. A roll belongs to the student's place in this
 * classroom, as the server keeps it. A save goes out in requests of at most
 * 98 students.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronLeft, ListOrdered, UserPlus } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { Button, EmptyState, ErrorState, InlineAlert, Input } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sectionKeys, useSaveRollNumbers, useSectionRoster } from '../../../hooks/useSections'
import { classroomTitle } from '../../../lib/classroom-title'
import { numberByName, repeatedRolls, rollNumberBatches, rollNumberRefusal, rollRows, rollValue } from '../../../lib/roll-numbers'
import { ROLL_NUMBER_MAX_LENGTH, type RollNumberItem } from '../../../types/wave1'
import { GradeChip } from './PeopleViews'

export function RollNumbersWorkspace({ section, schoolId, onDone }: { section: SectionResponseDto; schoolId: string; onDone: () => void }) {
  const { t } = useAcademicsI18n()
  const queryClient = useQueryClient()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const save = useSaveRollNumbers()
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [refusal, setRefusal] = useState<string | null>(null)
  const busy = save.isPending

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const rows = useMemo(() => rollRows(roster.data?.students ?? []), [roster.data])
  const nameOf = (id: string) => rows.find((r) => r.studentId === id)?.name ?? t('classrooms.people.rolls.anotherStudent')
  const values = useMemo(() => new Map(rows.map((r) => [r.studentId, rollValue(draft[r.studentId] ?? r.saved ?? '')])), [rows, draft])
  const repeats = useMemo(() => repeatedRolls(values), [values])
  const repeatedNumbers = new Set([...repeats.keys()].map((id) => values.get(id)?.toLowerCase())).size
  const changes = useMemo<RollNumberItem[]>(
    () => rows.filter((r) => values.get(r.studentId) !== r.saved).map((r) => ({ studentId: r.studentId, rollNumber: values.get(r.studentId) ?? null })),
    [rows, values],
  )

  const submit = () => {
    setRefusal(null)
    const saved = new Map(rows.map((r) => [r.studentId, r.saved]))
    save.mutate(
      { sectionId: section.sectionId, schoolId, batches: rollNumberBatches(saved, changes) },
      {
        onSuccess: () => {
          toast.success(t('classrooms.people.rolls.saved'))
          onDone()
        },
        onError: (err) => {
          const refused = rollNumberRefusal(err, t, nameOf)
          setRefusal(refused.text)
          if (refused.reload) void queryClient.invalidateQueries({ queryKey: sectionKeys.roster(section.sectionId) })
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onDone}
          className="inline-flex w-fit items-center gap-1 rounded-md text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.people.add.back')}
        </button>
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-[rgb(var(--text-primary))] !outline-none">
          {t('classrooms.people.rolls.title')}
        </h2>
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {t('classrooms.people.rolls.subtitle', { classroom: [classroomTitle(section), section.courseName].filter(Boolean).join(' · ') })}
        </p>
      </div>

      <div className="flex max-w-3xl flex-col overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))]">
        <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--border-secondary))] px-5 py-3">
          <p className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.rolls.note')}</p>
          <Button variant="outline" size="sm" onClick={() => setDraft(numberByName(rows))} disabled={busy || rows.length === 0}>
            <ListOrdered className="h-4 w-4" aria-hidden="true" />
            {t('classrooms.people.rolls.numberByName')}
          </Button>
        </div>

        {roster.isLoading ? (
          <div className="flex flex-col gap-2 px-5 py-4" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />
            ))}
          </div>
        ) : roster.isError ? (
          <ErrorState
            size="inline"
            title={t('classrooms.people.rolls.loadFailed')}
            action={
              <Button variant="outline" size="sm" onClick={() => void roster.refetch()}>
                {t('classrooms.people.rolls.retry')}
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            size="inline"
            icon={<UserPlus className="h-6 w-6" aria-hidden="true" />}
            title={t('classrooms.people.rolls.emptyTitle')}
            description={t('classrooms.people.rolls.emptyBody')}
          />
        ) : (
          <>
            <div aria-hidden="true" className="flex items-center gap-4 bg-[rgb(var(--background-primary))] px-5 py-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
              <span className="w-24 flex-none">{t('classrooms.people.rolls.col.roll')}</span>
              <span className="flex-1">{t('classrooms.people.rolls.col.student')}</span>
              <span>{t('classrooms.people.rolls.col.grade')}</span>
            </div>
            <ul aria-label={t('classrooms.people.rolls.title')} className="flex flex-col divide-y divide-[rgb(var(--border-secondary))]">
              {rows.map((r) => {
                const others = repeats.get(r.studentId)
                const repeatId = `roll-repeat-${r.studentId}`
                return (
                  <li key={r.studentId} className="flex items-center gap-4 px-5 py-2.5">
                    <Input
                      size="sm"
                      value={draft[r.studentId] ?? r.saved ?? ''}
                      onChange={(e) => {
                        const value = e.target.value
                        setDraft((prev) => ({ ...prev, [r.studentId]: value }))
                      }}
                      maxLength={ROLL_NUMBER_MAX_LENGTH}
                      invalid={!!others}
                      disabled={busy}
                      aria-label={t('classrooms.people.rolls.rollFor', { name: r.name })}
                      aria-describedby={others ? repeatId : undefined}
                      className="w-24 flex-none"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{r.name}</span>
                      {others ? (
                        <span id={repeatId} className="text-xs font-medium text-[rgb(var(--state-danger-fg))]">
                          {t('classrooms.people.rolls.repeated', { names: others.map(nameOf).join(', ') })}
                        </span>
                      ) : (
                        <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{r.number}</span>
                      )}
                    </span>
                    <GradeChip grade={r.grade} t={t} />
                  </li>
                )
              })}
            </ul>
          </>
        )}

        <div className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] px-5 py-4">
          {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
          <div className="flex flex-wrap items-center gap-3">
            <span role="status" className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">
              {repeatedNumbers > 0 ? (
                <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{t('classrooms.people.rolls.repeats', { count: repeatedNumbers })}</span>
              ) : changes.length > 0 ? (
                t('classrooms.people.rolls.unsaved', { count: changes.length })
              ) : (
                t('classrooms.people.rolls.noChanges')
              )}
            </span>
            <Button variant="outline" onClick={onDone} disabled={busy}>
              {t('classrooms.people.rolls.cancel')}
            </Button>
            <Button onClick={submit} disabled={changes.length === 0 || repeatedNumbers > 0} isLoading={busy}>
              {t('classrooms.people.rolls.save')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
