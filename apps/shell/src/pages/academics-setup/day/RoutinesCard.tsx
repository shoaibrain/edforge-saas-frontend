import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { weekdayName } from '@edforge/date-utils'
import { Button, DateInput, InlineAlert, Sheet, useConfirm } from '@edforge/ui'
import { Input, Select } from '@edforge/ui/forms'
import { useSettings } from '@/lib/shell-context'
import { schedulingErrorMessage } from '@/lib/scheduling/errors'
import { useDayRoutines, useDayRoutineWrites } from '@/hooks/useDayRoutines'
import { ROUTINE_BLOCK_KINDS, type DayRoutine, type RoutineBlock } from '@/services/day-routine.service'
import { useDayText } from './parts'
import { EMPTY_BLOCK, emptyRoutine, routineInput, routineProblems, type RoutineDraft } from './routines'

const draftOf = (r: DayRoutine): RoutineDraft => ({
  name: r.name,
  scope: r.scope,
  grades: (r.gradeLevels ?? []).join(', '),
  weekdays: r.weekdays ?? [],
  effectiveDate: r.effectiveDate,
  endDate: r.endDate ?? '',
  blocks: r.blocks.map((b) => ({ ...b })),
})

export function RoutinesCard({ schoolId, canCreate, canEdit, canDelete, today }: { schoolId: string; canCreate: boolean; canEdit: boolean; canDelete: boolean; today: string }) {
  const { t, k, time } = useDayText()
  const list = useDayRoutines(schoolId, true)
  const { save, remove } = useDayRoutineWrites(schoolId)
  const { confirm, sheet } = useConfirm()
  const [editing, setEditing] = useState<{ id?: string; draft: RoutineDraft } | null>(null)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string>()
  const routines = list.data ?? []

  const close = () => {
    setEditing(null)
    setTried(false)
    setError(undefined)
  }
  const submit = () => {
    if (!editing) return
    setTried(true)
    if (routineProblems(editing.draft).length > 0) return
    setError(undefined)
    save.mutate(
      { routineId: editing.id, body: routineInput(editing.draft, !!editing.id) },
      { onSuccess: close, onError: (err) => setError(schedulingErrorMessage(err, (key, values) => t(key, values))) },
    )
  }
  const drop = async (r: DayRoutine) => {
    const ok = await confirm({ tier: 2, title: k('routines.deleteTitle', { name: r.name }), body: k('routines.deleteBody'), confirmLabel: k('routines.delete'), cancelLabel: k('routines.keep') })
    if (!ok) return
    remove.mutate(r.routineId, { onError: (err) => toast.error(schedulingErrorMessage(err, (key, values) => t(key, values))) })
  }

  return (
    <section aria-labelledby="day-routines" className="flex flex-col gap-2 rounded-[14px] bg-[rgb(var(--background-secondary))] px-3.5 py-3 shadow-[0_0_0_1px_rgb(var(--border-primary)/0.35)]">
      <div className="flex items-center justify-between">
        <h2 id="day-routines" className="m-0 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">{k('routines.title')}</h2>
        {canCreate && (
          <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setEditing({ draft: emptyRoutine(today) })}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {k('routines.add')}
          </Button>
        )}
      </div>
      {list.isError ? (
        <InlineAlert variant="warning">{k('routines.loadFailed')}</InlineAlert>
      ) : routines.length === 0 ? (
        <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">{k('routines.empty')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {routines.map((r) => (
            <li key={r.routineId} className="flex items-center gap-2 border-t border-[rgb(var(--separator))] py-2 first:border-t-0">
              <span className="min-w-0 flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
                {r.name}
                <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">
                  {k(`routines.scope.${r.scope}`)} · {k('routines.blockCount', { count: r.blocks.length })}
                  {r.blocks[0] ? ` · ${time(r.blocks[0].startTime)}` : ''}
                </span>
              </span>
              {canEdit && (
                <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setEditing({ id: r.routineId, draft: draftOf(r) })}>
                  {k('routines.edit')}
                </Button>
              )}
              {canDelete && (
                <Button variant="ghost" size="sm" className="min-h-11" aria-label={k('routines.deleteLabel', { name: r.name })} onClick={() => void drop(r)}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && <RoutineSheet editing={editing} setDraft={(draft) => setEditing({ ...editing, draft })} tried={tried} busy={save.isPending} error={error} onClose={close} onSave={submit} today={today} />}
      {sheet}
    </section>
  )
}

function RoutineSheet({ editing, setDraft, tried, busy, error, onClose, onSave, today }: { editing: { id?: string; draft: RoutineDraft }; setDraft: (d: RoutineDraft) => void; tried: boolean; busy: boolean; error?: string; onClose: () => void; onSave: () => void; today: string }) {
  const { k, language } = useDayText()
  const { calendarSystem } = useSettings()
  const d = editing.draft
  const problems = tried ? routineProblems(d) : []
  const set = (patch: Partial<RoutineDraft>) => setDraft({ ...d, ...patch })
  const setBlock = (i: number, patch: Partial<RoutineBlock>) => set({ blocks: d.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)) })
  const toggleDay = (day: number) => set({ weekdays: d.weekdays.includes(day) ? d.weekdays.filter((x) => x !== day) : [...d.weekdays, day] })
  return (
    <Sheet
      open
      onClose={onClose}
      title={editing.id ? k('routines.editTitle') : k('routines.addTitle')}
      closeDisabled={busy}
      footer={
        <Button size="lg" className="w-full" onClick={onSave} disabled={busy}>
          {k('routines.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 px-4 pb-4">
        {error && <InlineAlert variant="danger">{error}</InlineAlert>}
        {problems.length > 0 && <InlineAlert variant="warning">{problems.map((p) => k(`routines.problem.${p}`)).join(' ')}</InlineAlert>}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {k('routines.name')}
          <Input value={d.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} className="min-h-11 text-base" />
        </label>
        <Select
          label={k('routines.scopeLabel')}
          options={[{ value: 'hostel', label: k('routines.scope.hostel') }, { value: 'school', label: k('routines.scope.school') }]}
          value={d.scope}
          onChange={(v) => v && set({ scope: v as RoutineDraft['scope'] })}
          buttonClassName="min-h-11"
        />
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {k('routines.grades')}
          <Input value={d.grades} onChange={(e) => set({ grades: e.target.value })} className="min-h-11 text-base" />
          <span className="text-xs font-normal text-[rgb(var(--text-tertiary))]">{k('routines.gradesHelp')}</span>
        </label>
        <fieldset className="m-0 flex flex-wrap gap-x-3 gap-y-1 border-0 p-0">
          <legend className="mb-1 text-sm font-medium">{k('routines.weekdays')}</legend>
          {[0, 1, 2, 3, 4, 5, 6].map((day) => (
            <label key={day} className="flex min-h-11 items-center gap-1.5 text-sm">
              <input type="checkbox" checked={d.weekdays.includes(day)} onChange={() => toggleDay(day)} />
              {weekdayName(day, language, 'short')}
            </label>
          ))}
          <span className="basis-full text-xs text-[rgb(var(--text-tertiary))]">{k('routines.weekdaysHelp')}</span>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput value={d.effectiveDate} onChange={(iso) => set({ effectiveDate: iso })} calendarSystem={calendarSystem} label={k('routines.from')} today={today} />
          <DateInput value={d.endDate} onChange={(iso) => set({ endDate: iso })} calendarSystem={calendarSystem} label={k('routines.until')} today={today} />
        </div>
        <h3 className="m-0 text-sm font-semibold">{k('routines.blocks')}</h3>
        {d.blocks.map((b, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--background-tertiary))] p-2.5">
            <Input aria-label={k('routines.blockName')} placeholder={k('routines.blockName')} value={b.name} maxLength={60} onChange={(e) => setBlock(i, { name: e.target.value })} className="min-h-11 text-base" />
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label={k('routines.blockStart')} type="time" value={b.startTime} onChange={(e) => setBlock(i, { startTime: e.target.value })} className="min-h-11 text-base" />
              <Input aria-label={k('routines.blockEnd')} type="time" value={b.endTime} onChange={(e) => setBlock(i, { endTime: e.target.value })} className="min-h-11 text-base" />
            </div>
            <div className="flex items-end gap-2">
              <Select
                aria-label={k('routines.blockKind')}
                options={ROUTINE_BLOCK_KINDS.map((kind) => ({ value: kind, label: k(`routines.kind.${kind}`) }))}
                value={b.kind}
                onChange={(v) => v && setBlock(i, { kind: v as RoutineBlock['kind'] })}
                buttonClassName="min-h-11"
              />
              <Button variant="ghost" size="sm" className="min-h-11" aria-label={k('routines.removeBlock')} disabled={d.blocks.length === 1} onClick={() => set({ blocks: d.blocks.filter((_, j) => j !== i) })}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ))}
        <Button variant="secondary" className="min-h-11" onClick={() => set({ blocks: [...d.blocks, { ...EMPTY_BLOCK }] })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {k('routines.addBlock')}
        </Button>
      </div>
    </Sheet>
  )
}
