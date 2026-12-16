/**
 * ReplaceTeacherDialog — a teacher left: put another teacher in every open
 * classroom they are on, from the Classrooms tab. Each classroom gets one
 * dated staff update (PATCH /academics/sections/:id with `staff` and
 * `effectiveDate`), so earlier days keep the old teacher in the timetable and
 * registers. A classroom the server refuses is listed; the rest are done.
 */
import { useEffect, useMemo, useState } from 'react'
import { Loader2, UserRoundCog } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Button, DateInput, Modal, ModalFooter, Select } from '@edforge/ui'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client/errors'
import { checkSection, getSection, updateSection } from '../../../services/academics.service'
import { sectionKeys } from '../../../hooks/useSections'
import { ENDED_EMPLOYMENT, flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../hooks/useStaff'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { UpdateSectionBody } from '../../../types/wave1'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { classroomTitle } from '../../../lib/classroom-title'
import { teachesHere, type ClassroomRow } from '../../../lib/school/classrooms'
import { replaceTeacherInStaff, staffOf } from '../../../lib/school/replace-teacher'

export type ReplaceRow = Pick<ClassroomRow, 'id' | 'title' | 'isActive' | 'teacherId' | 'coTeacherIds'>

export interface ReplaceTeacherDialogProps {
  open: boolean
  onClose: () => void
  schoolId: string
  rows: readonly ReplaceRow[]
  teachers?: readonly { staffId: string; name: string }[]
  defaultFromId?: string | null
}

export function ReplaceTeacherDialog({ open, onClose, schoolId, rows, teachers, defaultFromId }: ReplaceTeacherDialogProps) {
  const { t } = useAcademicsI18n()
  const queryClient = useQueryClient()
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const staffQuery = useSchoolStaff(schoolId, open && !!schoolId)
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [date, setDate] = useState(today)
  const [working, setWorking] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const [summary, setSummary] = useState<{ names: string[]; to: string; from: string; date: string } | null>(null)

  useEffect(() => {
    if (!open) return
    setFromId(defaultFromId ?? '')
    setToId('')
    setDate(today)
    setProblems([])
    setSummary(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultFromId])

  const staff = useMemo(() => flattenStaffData(staffQuery.data), [staffQuery.data])
  const fromOptions = useMemo(
    () => teachers
      ? teachers.map((x) => ({ value: x.staffId, label: x.name }))
      : staff.map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) })).sort((a, b) => a.label.localeCompare(b.label)),
    [teachers, staff],
  )
  const toOptions = useMemo(
    () => staff
      .filter((s) => s.staffId !== fromId && !(s.employmentStatus && ENDED_EMPLOYMENT.has(s.employmentStatus)))
      .map((s) => ({ value: s.staffId, label: getStaffDisplayName(s) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [staff, fromId],
  )
  const affected = useMemo(() => (fromId ? rows.filter((r) => r.isActive && teachesHere(r, fromId)) : []), [rows, fromId])
  const toName = toOptions.find((o) => o.value === toId)?.label ?? ''

  const apply = async () => {
    setWorking(true)
    setProblems([])
    const reasonOf = (err: unknown) => readApiError(err).message || t('school.classrooms.replace.failed')
    // Read and dry-run every classroom first; nothing is written while one would be refused.
    const plan: Array<{ title: string; id: string; body: UpdateSectionBody }> = []
    let untouched = 0
    const clashes: string[] = []
    for (const row of affected) {
      try {
        const section = await getSection(row.id, schoolId)
        if (section.status === 'closed') continue
        const next = replaceTeacherInStaff(staffOf(section), fromId, toId)
        if (next.kind === 'absent') {
          untouched++
          continue
        }
        const body: UpdateSectionBody = {
          staff: next.staff,
          ...(next.primaryTeacherId && { primaryTeacherId: next.primaryTeacherId }),
          effectiveDate: date,
          ...(typeof section.version === 'number' && { expectedVersion: section.version }),
        }
        const check = await checkSection({ mode: 'update', schoolId, sectionId: row.id, section: body })
        for (const issue of check.errors) clashes.push(t('school.classrooms.replace.refused', { classroom: row.title, reason: issue.message }))
        plan.push({ title: row.title, id: row.id, body })
      } catch (err) {
        clashes.push(t('school.classrooms.replace.refused', { classroom: row.title, reason: reasonOf(err) }))
      }
    }
    if (clashes.length > 0) {
      setProblems([t('school.classrooms.replace.nothingChanged'), ...clashes])
      setWorking(false)
      return
    }
    const refused: string[] = []
    const changed: string[] = []
    for (const item of plan) {
      try {
        await updateSection(item.id, schoolId, item.body)
        changed.push(item.title)
      } catch (err) {
        refused.push(t('school.classrooms.replace.refused', { classroom: item.title, reason: reasonOf(err) }))
      }
    }
    await queryClient.invalidateQueries({ queryKey: sectionKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['classrooms'] })
    setWorking(false)
    if (refused.length === 0) {
      toast.success(t('school.classrooms.replace.done', { done: changed.length + untouched, total: affected.length }))
      setSummary({ names: changed, to: toName, from: fromOptions.find((o) => o.value === fromId)?.label ?? '', date })
    } else {
      setProblems(refused)
    }
  }

  const same = !!fromId && fromId === toId
  return (
    <Modal presentation="panel" open={open} onClose={onClose} title={t('school.classrooms.replace.title')} description={t('school.classrooms.replace.description')} size="md">
      {summary ? (
        <div className="space-y-3" role="status">
          <p className="text-sm font-medium">{t('school.classrooms.replace.summary', { to: summary.to, from: summary.from, date: formatSchoolDate(summary.date, 'medium', { calendar: regional?.calendarSystem ?? 'gregorian' }), count: summary.names.length })}</p>
          <ul className="max-h-56 space-y-1 overflow-y-auto text-sm text-[rgb(var(--text-secondary))]">
            {summary.names.map((n) => <li key={n}>{n}</li>)}
          </ul>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.classrooms.replace.summaryNote')}</p>
        </div>
      ) : (
      <div className="space-y-4">
        <Select
          controlId="replaceFrom"
          label={t('school.classrooms.replace.from')}
          value={fromId}
          onChange={(v) => { setFromId(v ?? ''); setProblems([]) }}
          disabled={working}
          placeholder={t('school.classrooms.replace.pick')}
          required
          options={fromOptions}
        />
        <Select
          controlId="replaceTo"
          label={t('school.classrooms.replace.to')}
          value={toId}
          onChange={(v) => { setToId(v ?? ''); setProblems([]) }}
          disabled={working || !fromId}
          placeholder={t('school.classrooms.replace.pick')}
          error={same ? t('school.classrooms.replace.different') : undefined}
          required
          options={toOptions}
        />
        <DateInput
          id="replaceDate"
          label={t('school.classrooms.replace.date')}
          value={date}
          onChange={(d) => setDate(d || today)}
          calendarSystem={regional?.calendarSystem ?? 'gregorian'}
          today={today}
          max={today}
        />
        <p className="-mt-2 text-xs text-[rgb(var(--text-tertiary))]">{t('school.classrooms.replace.dateHelp')}</p>
        {fromId && (
          affected.length === 0 ? (
            <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.classrooms.replace.none')}</p>
          ) : (
            <div>
              <p className="mb-1 text-sm font-medium">{t('school.classrooms.replace.classrooms', { count: affected.length })}</p>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-sm text-[rgb(var(--text-secondary))]">
                {affected.map((r) => (
                  <li key={r.id}>
                    {r.title}
                    {toId && r.coTeacherIds.includes(toId) && r.teacherId === fromId ? ` — ${t('school.classrooms.replace.promoted', { name: toName })}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
        {problems.length > 0 && (
          <ul role="alert" className="space-y-1 text-sm text-[rgb(var(--state-danger-fg))]">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </div>
      )}
      <ModalFooter>
        {summary ? (
          <Button type="button" onClick={onClose} className="min-w-32">{t('school.classrooms.replace.close')}</Button>
        ) : (<>
        <Button type="button" variant="outline" onClick={onClose} disabled={working}>{t('actions.cancel')}</Button>
        <Button type="button" onClick={apply} disabled={working || !fromId || !toId || same || affected.length === 0} className="min-w-32">
          {working ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t('school.classrooms.replace.working')}</>) : (<><UserRoundCog className="mr-2 h-4 w-4" />{t('school.classrooms.replace.apply')}</>)}
        </Button>
        </>)}
      </ModalFooter>
    </Modal>
  )
}

/** The phone's entry: reads the year's classrooms itself, so the list screen carries no extra read until it opens. */
export function PhoneReplaceTeacher({ schoolId, yearId, onClose }: { schoolId: string; yearId: string; onClose: () => void }) {
  const school = useAllSchoolSections(schoolId, yearId || undefined)
  const rows = useMemo<ReplaceRow[]>(
    () => school.sections.map((s) => ({
      id: s.sectionId,
      title: classroomTitle(s),
      isActive: s.isActive !== false && s.status !== 'closed',
      teacherId: s.primaryTeacherId ?? '',
      coTeacherIds: s.coTeacherIds ?? [],
    })),
    [school.sections],
  )
  return <ReplaceTeacherDialog open onClose={onClose} schoolId={schoolId} rows={rows} />
}
