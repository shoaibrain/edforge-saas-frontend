/**
 * Assign students to an opt-in fee, or end their assignment (#701). The
 * school's active roster, narrowed by grade and name; bills include the fee
 * for a student whose assignment covers the billing date.
 */
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Users } from 'lucide-react'
import type { FeeStructure } from '@edforge/types'
import { useTranslation } from '@edforge/i18n'
import { Button, Checkbox, DateInput, SearchPill, cn } from '@edforge/ui'
import { useBulkFeeAssignments, useEnrolledStudents, useFeeAssignments } from '@edforge/finance-services'
import { FinanceDrawerShell } from '../../shared/FinanceDrawerShell'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { gradeLabelOf } from '../../billing/generate-invoice/labels'
import { compareGrades } from '../../billing/generate-invoice/selection'
import { CHIP_SELECTED } from '../../shared/chip-styles'

const CHIP = 'inline-flex h-8 items-center rounded-lg border px-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]'

interface Row {
  studentId: string
  name: string
  grade: string
  /** The active assignment's first covered day, if the student is assigned. */
  since?: string
}

export function FeeAssignmentsDrawer({ fee, schoolId, onClose }: { fee: FeeStructure; schoolId: string; onClose: () => void }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeAssignments.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const settings = useFinanceSettings()
  const calendar = calendarKind(settings.calendarSystem)
  const today = useSchoolToday()

  const roster = useEnrolledStudents(schoolId)
  const assignments = useFeeAssignments(schoolId, fee.id)
  const bulk = useBulkFeeAssignments(schoolId)

  const [grade, setGrade] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [from, setFrom] = useState(today)

  const rows = useMemo<Row[]>(() => {
    const since = new Map((assignments.data ?? []).map((a) => [a.studentId, a.effectiveFrom]))
    const limit = fee.gradeLevels?.length ? new Set(fee.gradeLevels) : null
    const out: Row[] = (roster.data ?? [])
      .filter((s) => !limit || limit.has(s.currentGradeLevel) || since.has(s.studentId))
      .map((s) => ({ studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel, since: since.get(s.studentId) }))
    const known = new Set(out.map((r) => r.studentId))
    // Assigned students who left the active roster can still be ended.
    for (const [studentId, date] of since) if (!known.has(studentId)) out.push({ studentId, name: k('unknownStudent'), grade: '', since: date })
    return out.sort((a, b) => compareGrades(a.grade, b.grade) || a.name.localeCompare(b.name))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- k is stable per language
  }, [roster.data, assignments.data, fee.gradeLevels, lang])

  const grades = useMemo(() => [...new Set(rows.map((r) => r.grade).filter(Boolean))].sort(compareGrades), [rows])
  const needle = q.trim().toLowerCase()
  const shown = rows.filter((r) => (!grade || r.grade === grade) && (!needle || r.name.toLowerCase().includes(needle)))
  const assignedCount = rows.filter((r) => r.since).length
  const picked = rows.filter((r) => selected.has(r.studentId))
  const toAssign = picked.filter((r) => !r.since).map((r) => r.studentId)
  const toEnd = picked.filter((r) => r.since).map((r) => r.studentId)
  const allShown = shown.length > 0 && shown.every((r) => selected.has(r.studentId))
  const someShown = shown.some((r) => selected.has(r.studentId))

  const toggle = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })

  const run = async (action: 'assign' | 'end') => {
    const studentIds = action === 'assign' ? toAssign : toEnd
    if (studentIds.length === 0) return
    try {
      const res = await bulk.mutateAsync({
        feeStructureId: fee.id,
        dto: action === 'assign' ? { studentIds, action, effectiveFrom: from } : { studentIds, action },
      })
      const parts = [k(action === 'assign' ? 'result.assigned' : 'result.ended', { count: res.changed.length })]
      if (res.unchanged.length > 0) parts.push(k('result.unchanged', { count: res.unchanged.length }))
      if (res.failed.length > 0) parts.push(k('result.failed', { count: res.failed.length }))
      ;(res.failed.length > 0 ? toast.warning : toast.success)(parts.join(' · '))
      // The ones that failed stay ticked, so they can be seen and tried again.
      setSelected(new Set(res.failed.map((f) => f.studentId)))
    } catch (err) {
      toast.error(financeErrorMessage(err, t) ?? k('error'))
    }
  }

  const loading = roster.isLoading || assignments.isLoading
  // A read that failed, or waits for a connection, is not "nobody assigned".
  const unread = [roster, assignments].filter((r) => r.data === undefined && (r.isError || r.fetchStatus === 'paused'))

  return (
    <FinanceDrawerShell
      open
      onClose={onClose}
      title={k('title', { fee: fee.name })}
      subtitle={loading || unread.length > 0 ? undefined : k('subtitle', { count: assignedCount })}
      icon={<Users className="h-5 w-5" aria-hidden="true" />}
      closeDisabled={bulk.isPending}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-sm text-[rgb(var(--text-secondary))]">{k('selected', { count: picked.length })}</span>
          <Button variant="outline" disabled={toEnd.length === 0 || bulk.isPending} onClick={() => void run('end')}>
            {k('end', { count: toEnd.length })}
          </Button>
          <Button disabled={toAssign.length === 0 || !from || bulk.isPending} onClick={() => void run('assign')}>
            {k('assign', { count: toAssign.length })}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('help')}</p>
        <DateInput id="assign-from" label={k('from')} value={from} onChange={setFrom} calendarSystem={settings.calendarSystem} today={today} />
        <SearchPill value={q} onChange={setQ} placeholder={k('search')} label={k('search')} />
        {grades.length > 1 && (
          <span role="group" aria-label={k('grades')} className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={grade === null} className={cn(CHIP, grade === null ? CHIP_SELECTED : CHIP_OFF)} onClick={() => setGrade(null)}>{k('allGrades')}</button>
            {grades.map((g) => (
              <button key={g} type="button" aria-pressed={grade === g} className={cn(CHIP, grade === g ? CHIP_SELECTED : CHIP_OFF)} onClick={() => setGrade(grade === g ? null : g)}>
                {gradeLabelOf(g, t)}
              </button>
            ))}
          </span>
        )}
        {unread.length > 0 ? (
          <p role="alert" className="flex flex-wrap items-center gap-x-3 text-sm text-[rgb(var(--text-secondary))]">
            {k('readFailed')}
            <button type="button" className="min-h-11 font-semibold text-[rgb(var(--text-primary))] underline" onClick={() => unread.forEach((r) => void r.refetch())}>{k('retry')}</button>
          </p>
        ) : loading ? (
          <p className="text-sm text-[rgb(var(--text-tertiary))]">{k('loading')}</p>
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[rgb(var(--border-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{k('none')}</p>
        ) : (
          <ul aria-label={k('students')} className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary)/0.45)]">
            <li className="flex items-center gap-3 bg-[rgb(var(--background-secondary))] px-3 py-2 text-sm font-semibold">
              <Checkbox size="sm" checked={allShown} indeterminate={someShown && !allShown} onChange={() => toggle(shown.map((r) => r.studentId), !allShown)} aria-label={k('selectAll')} />
              <span className="text-[rgb(var(--text-secondary))]">{k('shown', { count: shown.length })}</span>
            </li>
            {shown.map((r) => (
              <li key={r.studentId} className="flex items-center gap-3 border-t border-[rgb(var(--border-primary)/0.35)] px-3 py-2">
                <Checkbox size="sm" checked={selected.has(r.studentId)} onChange={() => toggle([r.studentId], !selected.has(r.studentId))} aria-label={k('pick', { name: r.name })} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{r.name}</span>
                {r.grade && <span className="text-xs text-[rgb(var(--text-tertiary))]">{gradeLabelOf(r.grade, t)}</span>}
                {r.since && (
                  <span className="rounded-full bg-[rgb(var(--area-academics-soft))] px-2 py-0.5 text-xs font-semibold text-[rgb(var(--area-academics-ink))]">
                    {k('since', { date: dayLabel(r.since, calendar, lang) })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </FinanceDrawerShell>
  )
}
