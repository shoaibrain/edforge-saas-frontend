/**
 * The roll call behind Take attendance, shared by the desktop step and the
 * phone screen so both follow one set of rules: what the server holds, the
 * rows another classroom locked (daily presence), the draft, what changed,
 * who still needs a reason, clearing saved marks, and saving through the
 * offline queue (one bulk POST per save).
 *
 * `defaultPresent` (#717 decision 4; every width since P-5): on a day with
 * nothing saved, every unlocked student reads as present until the teacher
 * marks an exception. The default is a view, not stored, so a late-loading
 * lock or holiday never leaves a stale mark behind.
 *
 * Writes only on Save (Q6, S11-05). The rows the teacher tapped are kept on
 * this device as a draft and restored after a reload (a queued save first,
 * then the draft, then the server); the draft is never sent. A queued save
 * that already matches the server is dropped, not sent again.
 *
 * Each sent row carries the version of the mark the teacher loaded
 * (edforge#1659), so a mark someone else changed meanwhile comes back as a
 * conflict: the teacher's mark stays in the draft beside "Use theirs".
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useSectionRoster } from '../../../../../hooks/useSections'
import { useAttendancePolicy, useCalendarDate, usePresenceLocks } from '../../../../../hooks/useAttendance'
import { useClearSectionAttendance, useRecordBulkSectionAttendance, useSectionAttendanceRecords } from '../../../../../hooks/useSectionAttendance'
import { useOfflineAttendance } from '../../../../../hooks/useOfflineAttendance'
import { clearMarkRefusal } from '../../../../../lib/grade-refusals'
import { classroomTitle } from '../../../../../lib/classroom-title'
import { useAcadFlag } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { hasProblems, newMutationId, outcomeLines, ownedElsewhere, sortOutcomes } from '../../../../../lib/attendance-outcomes'
import {
  LOCK_ALLOWED,
  applyBulk,
  changedRecords,
  clearedOnServer,
  entryChanged,
  entryFromServer,
  needsReason,
  rollConflicts,
  rollCounts,
  setStatus,
  type RollEntry,
  type RollServerRecord,
  type RollStatus,
  type RollStudent,
} from '../../../../../lib/progress-steps'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface RollLock {
  status: string
  where: string
}

export interface RollCallStudent extends RollStudent {
  /** The classroom roll number, when the school numbers its rolls. */
  roll: string | null
}

export interface UseRollCallOptions {
  section: SectionResponseDto
  schoolId: string
  day: string
  today: string
  canTake: boolean
  closed: boolean
  defaultPresent?: boolean
  /** When each late student came in ("09:36", school time), sent with their mark. */
  checkInTimes?: Readonly<Record<string, string>>
  /** The page says a save's outcome itself: no saved toast, none for a failure it offers to retry. */
  quiet?: boolean
  t: Translate
}

const PRESENT: RollEntry = { status: 'present', reason: '', note: '' }

/** The loaded mark's version; 0 when none was shown. A server without versions gets none. */
function expectedVersionOf(record: RollServerRecord | undefined): number | undefined {
  if (!record) return 0
  return typeof record.version === 'number' ? record.version : undefined
}

export function useRollCall({ section, schoolId, day, today, canTake, closed, defaultPresent = false, checkInTimes, quiet, t }: UseRollCallOptions) {
  const sectionId = section.sectionId
  const roster = useSectionRoster({ sectionId, schoolId, date: day, enabled: !!schoolId })
  const read = useSectionAttendanceRecords({ sectionId, schoolId, date: day, enabled: !!schoolId })
  // Older marks are stored as "tardy", which has no words or button of its own: it is late.
  const marks = useMemo(() => read.data?.map((r) => ((r.status as string) === 'tardy' ? { ...r, status: 'late' as const } : r)), [read.data])
  const records = { ...read, data: marks }
  const calendarDay = useCalendarDate({ schoolId, date: day, enabled: !!schoolId })
  const policy = useAttendancePolicy(schoolId)
  const daily = policy.data?.effectiveMode === 'daily_presence'
  const locksQuery = usePresenceLocks(daily ? schoolId : undefined, daily ? day : undefined)
  const bulk = useRecordBulkSectionAttendance({ quiet })
  const clear = useClearSectionAttendance()
  const versioned = useAcadFlag('acadSectionAttendanceVersioning')

  // Policy, locks and the calendar load after the roll paints; they only hold Save back,
  // so a defaulted row is never sent for a student another classroom already holds.
  // Save and the bulk actions need both whole answers (edforge#1665): a roll call on a missing or failed
  // read would write marks over ones it never saw.
  const readLoading = roster.isLoading || records.isLoading
  // The server takes a mark for a student another classroom holds, so a failed policy or locks read blocks too.
  const locksFailed = policy.isError || (daily && locksQuery.isError)
  const complete = !readLoading && !!roster.data && !!records.data && !roster.isError && !records.isError && !locksFailed
  const rulesReady = !calendarDay.isLoading && !policy.isLoading && (!daily || !locksQuery.isLoading)
  const holiday = calendarDay.data != null && !calendarDay.data.isInstructionalDay
  const holidayReason = calendarDay.data?.calendarEvents?.[0]?.description ?? ''
  const correcting = !holiday && day < today
  const readOnly = holiday || !canTake || closed

  const students = useMemo<RollCallStudent[]>(
    () =>
      (roster.data?.students ?? []).map((s) => ({
        studentId: s.studentId,
        name: s.studentName?.trim() || s.studentNumber || s.studentId,
        number: s.studentNumber ?? '',
        roll: (s as { rollNumber?: string | null }).rollNumber ?? null,
      })),
    [roster.data],
  )
  const ids = useMemo(() => students.map((s) => s.studentId), [students])
  const server = useMemo(() => new Map<string, RollServerRecord>((records.data ?? []).map((r) => [r.studentId, r])), [records.data])
  const locked = useMemo(() => {
    const map = new Map<string, RollLock>()
    for (const l of locksQuery.data?.locks ?? []) {
      if (l.lockedBySectionId !== sectionId) map.set(l.studentId, { status: l.status, where: l.lockedBySectionName ?? '' })
    }
    return map
  }, [locksQuery.data, sectionId])
  const lockedIds = useMemo(() => new Set(locked.keys()), [locked])

  const [draft, setDraft] = useState<Record<string, RollEntry>>({})
  const [loaded, setLoaded] = useState<Map<string, RollServerRecord> | null>(null)

  const offline = useOfflineAttendance({
    schoolId,
    sectionId,
    date: day,
    label: classroomTitle(section),
    onSave: async (recs, mutationId, open) => {
      const result = await bulk.mutateAsync({ date: day, schoolId, sectionId, records: recs, mutationId })
      // A retry sends the first request again: only the rows still open are news.
      const sorted = sortOutcomes(open, result)
      if (hasProblems(sorted)) {
        const lines = outcomeLines(sorted, nameOfRef.current, t)
        toast.warning(t('classrooms.progress.roll.outcome.title', { count: sorted.conflict.length + sorted.refused.length + sorted.retry.length, saved: sorted.saved.length }), {
          description: lines.join(' '),
        })
        // Another classroom holds these students today: a mark other than Late or Excused can't stand here.
        const owned = ownedElsewhere(sorted)
        if (owned.length > 0) {
          setDraft((prev) => {
            const next = { ...prev }
            for (const id of owned) delete next[id]
            return next
          })
        }
      }
      return result
    },
  })
  const pending = offline.pending ?? null
  const kept = offline.draft ?? null
  useEffect(() => {
    if (records.data && loaded === null) {
      const next: Record<string, RollEntry> = {}
      const onServer = new Map(records.data.map((r) => [r.studentId, r]))
      for (const r of records.data) next[r.studentId] = entryFromServer(r)
      const seen = new Map(onServer)
      // A tap kept from before someone else's save stays marked as changed elsewhere, so a reload can't hide it.
      const keep = (p: { studentId: string; expectedVersion?: number }) => {
        const version = expectedVersionOf(onServer.get(p.studentId))
        if (p.expectedVersion !== undefined && version !== undefined && p.expectedVersion !== version) seen.delete(p.studentId)
      }
      const asEntry = (p: { status: string | null; excuseReason?: string; notes?: string }): RollEntry => ({ status: (p.status as RollStatus | null) ?? null, reason: p.excuseReason ?? '', note: p.notes ?? '' })
      // The marks tapped before a reload (local only), then a save kept on this device: each wins over the server copy.
      for (const d of kept ?? []) {
        next[d.studentId] = asEntry(d)
        keep(d)
      }
      const queued = pending ?? []
      if (queued.length > 0 && queued.every((p) => !entryChanged(asEntry(p), onServer.get(p.studentId)))) {
        // The server already holds this save (it went out before a reload): drop it, never send it again.
        offline.clearSaved()
      } else {
        for (const p of queued) {
          next[p.studentId] = asEntry(p)
          keep(p)
        }
      }
      setDraft(next)
      setLoaded(seen)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records.data, loaded, pending, kept])

  // From the first frame the answer is in: an unsaved day must not flash as not marked.
  const defaulting = defaultPresent && !!records.data && server.size === 0 && !readOnly
  // An untouched row shows the server's mark: after this device's own save the present default ends, and the rows it filled are on the server.
  const base = useCallback(
    (id: string): RollEntry => (defaulting ? PRESENT : entryFromServer(server.get(id))),
    [defaulting, server],
  )
  const entries = useMemo(() => {
    const out: Record<string, RollEntry> = {}
    for (const id of ids) out[id] = draft[id] ?? base(id)
    return out
  }, [ids, draft, base])

  const changedIds = useMemo(() => ids.filter((id) => entryChanged(entries[id], server.get(id))), [ids, entries, server])
  const dirty = changedIds.length > 0
  // What leaving would lose: the teacher's own taps. The everyone-present default isn't theirs to lose.
  const lostIds = useMemo(
    () => changedIds.filter((id) => id in draft && !(defaulting && draft[id].status === 'present' && !draft[id].reason && !draft[id].note)),
    [changedIds, draft, defaulting],
  )

  // Keep what the teacher tapped (not the present default) on this device until it matches the server.
  const tapped = useMemo(
    () => changedIds.filter((id) => id in draft).map((id) => ({ studentId: id, status: entries[id].status, notes: entries[id].note, excuseReason: entries[id].reason || undefined, expectedVersion: expectedVersionOf(loaded?.get(id)) })),
    [changedIds, draft, entries, loaded],
  )
  const tappedKey = JSON.stringify(tapped)
  const { keepDraft, dropDraft } = offline
  useEffect(() => {
    if (loaded === null || readOnly) return
    if (tapped.length === 0) dropDraft()
    else keepDraft(tapped as never)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tappedKey, loaded, readOnly, keepDraft, dropDraft])
  useEffect(() => {
    if (!dirty && loaded !== null && records.data) setLoaded(new Map(records.data.map((r) => [r.studentId, r])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, records.data])
  const conflicts = useMemo(() => (loaded ? rollConflicts(loaded, server, changedIds) : []), [loaded, server, changedIds])
  const conflictSet = useMemo(() => new Set(conflicts), [conflicts])
  const counts = useMemo(() => rollCounts(ids, entries, lockedIds), [ids, entries, lockedIds])
  const needReasonIds = useMemo(() => ids.filter((id) => needsReason(entries[id])), [ids, entries])

  useEffect(() => {
    if (lostIds.length === 0) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [lostIds.length])

  const nameOf = useCallback((id: string) => students.find((s) => s.studentId === id)?.name ?? '', [students])
  const nameOfRef = useRef(nameOf)
  nameOfRef.current = nameOf

  const update = useCallback(
    (id: string, fn: (e: RollEntry) => RollEntry) => setDraft((prev) => ({ ...prev, [id]: fn(prev[id] ?? base(id)) })),
    [base],
  )
  const choose = useCallback(
    (id: string, status: RollStatus | null) => {
      if (readOnly || !complete) return
      if (status && lockedIds.has(id) && !LOCK_ALLOWED.includes(status)) return
      update(id, (e) => setStatus(e, status))
    },
    [readOnly, complete, lockedIds, update],
  )
  /** Sets (or clears) many rows at once; returns the draft before, for Undo. */
  const bulkSet = useCallback(
    (rowIds: readonly string[], status: RollStatus | null) => {
      const before = draft
      if (complete) setDraft(applyBulk(entries, rowIds, status, lockedIds))
      return before
    },
    [complete, draft, entries, lockedIds],
  )
  const restore = useCallback((snapshot: Record<string, RollEntry>) => setDraft(snapshot), [])

  const useTheirs = useCallback(() => {
    setDraft((prev) => {
      const next = { ...prev }
      for (const id of conflicts) next[id] = entryFromServer(server.get(id))
      return next
    })
    // Their mark is now the one the teacher saw: a later change to it is checked against its version.
    setLoaded((prev) => {
      if (!prev) return prev
      const next = new Map(prev)
      for (const id of conflicts) {
        const r = server.get(id)
        if (r) next.set(id, r)
        else next.delete(id)
      }
      return next
    })
  }, [conflicts, server])

  const toSend = useCallback(
    () =>
      changedRecords(ids, entries, server).map((r) => ({
        studentId: r.studentId,
        status: r.status,
        notes: r.notes ?? '',
        excuseReason: r.excuseReason,
        // A row shown as changed elsewhere: Save means "keep mine" over the mark now on the server.
        expectedVersion: expectedVersionOf(conflictSet.has(r.studentId) ? server.get(r.studentId) : loaded?.get(r.studentId)),
        ...(r.status === 'late' && checkInTimes?.[r.studentId] ? { checkInTime: checkInTimes[r.studentId] } : {}),
      })),
    [ids, entries, server, loaded, conflictSet, checkInTimes],
  )

  const saveMarks = useCallback(() => {
    const recs = toSend()
    if (recs.length === 0) return
    offline.persistLocally(recs as never)
    void offline.save()
  }, [toSend, offline])

  const [clearing, setClearing] = useState<string[] | null>(null)
  const [clearBusy, setClearBusy] = useState(false)

  /**
   * Starts a save. Rows still missing a reason stop it (the caller asks for
   * them); saved rows unmarked here open the clear confirm first.
   */
  const requestSave = useCallback((keepMine = false): 'saved' | 'needsReason' | 'confirmClear' | 'nothing' => {
    if (readOnly || !rulesReady || !complete) return 'nothing'
    // Over someone else's mark only when the teacher says so, with theirs in front of them.
    if (conflicts.length > 0 && !keepMine) return 'nothing'
    if (needReasonIds.length > 0) return 'needsReason'
    const cleared = clearedOnServer(ids, entries, server)
    if (cleared.length > 0) {
      setClearing(cleared)
      return 'confirmClear'
    }
    if (changedIds.length === 0) return 'nothing'
    saveMarks()
    return 'saved'
  }, [readOnly, rulesReady, complete, conflicts, needReasonIds, ids, entries, server, changedIds, saveMarks])

  /** Clears the confirmed marks one by one, then saves the rest of the roll. */
  const clearAndSave = useCallback(
    async (studentIds: string[]): Promise<number> => {
      setClearBusy(true)
      const failed: Array<{ name: string; text: string }> = []
      let cleared = 0
      for (const studentId of studentIds) {
        try {
          await clear.mutateAsync({
            date: day,
            sectionId,
            studentId,
            schoolId,
            ...(versioned ? { expectedVersion: expectedVersionOf(server.get(studentId)), mutationId: newMutationId() } : {}),
          })
          cleared += 1
        } catch (err) {
          const refused = clearMarkRefusal(err, t)
          if (refused.gone) cleared += 1
          else failed.push({ name: nameOf(studentId), text: refused.text })
        }
      }
      setClearBusy(false)
      setClearing(null)
      if (!quiet && cleared > 0) toast.success(t('classrooms.progress.roll.cleared', { count: cleared }))
      if (!quiet && failed.length > 0) {
        toast.error(t('classrooms.progress.roll.clearFailed', { count: failed.length, names: failed.map((f) => f.name).join(', ') }), { description: failed[0].text })
      }
      saveMarks()
      return failed.length
    },
    [clear, versioned, server, day, sectionId, schoolId, t, nameOf, saveMarks, quiet],
  )

  return {
    loading: readLoading,
    /** A read failed or came back without an answer: nothing on screen may be saved. */
    failed: !readLoading && !complete,
    /** The server refused a read (403): the person may open the class but not its roll. */
    forbidden: readApiError(roster.error).status === 403 || readApiError(records.error).status === 403,
    complete,
    retry: () => {
      void roster.refetch?.()
      void records.refetch?.()
      if (policy.isError) void policy.refetch()
      if (daily && locksQuery.isError) void locksQuery.refetch()
    },
    students,
    ids,
    entries,
    server,
    locked,
    lockedIds,
    rulesReady,
    holiday,
    holidayReason,
    correcting,
    readOnly,
    defaulting,
    changedIds,
    lostIds,
    dirty,
    conflicts,
    /** Each of them as it is now on the server, beside what is marked here. */
    conflictRows: conflicts.map((id) => ({ studentId: id, name: nameOf(id), theirs: entryFromServer(server.get(id)), mine: entries[id] })),
    counts,
    needReasonIds,
    nameOf,
    update,
    choose,
    bulkSet,
    restore,
    useTheirs,
    requestSave,
    saveMarks,
    clearing,
    setClearing,
    clearBusy,
    clearAndSave,
    offline: {
      saveStatus: offline.saveStatus,
      isOnline: offline.isOnline,
      save: offline.save,
      pending,
      savedAt: offline.savedAt ?? null,
      lastAttemptAt: offline.lastAttemptAt ?? null,
      refusal: offline.refusal ?? null,
      outcome: offline.outcome ?? null,
    },
  }
}

export type RollCall = ReturnType<typeof useRollCall>
