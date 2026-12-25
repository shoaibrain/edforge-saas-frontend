/**
 * The register's lines: the day as last read, with this person's own changes
 * kept on top. A reread (someone else saved the day) replaces what they didn't
 * touch and leaves what they did.
 */
import { useCallback, useMemo, useState } from 'react'
import type { RegisterLine } from '../lib/people'

type Marks = ReadonlyMap<string, Partial<RegisterLine>>
const NONE: Marks = new Map()

export function useRegisterLines(base: RegisterLine[], day: string) {
  // `sent` is what was on screen when a save went through: the next read holds these changes.
  const [edits, setEdits] = useState<{ day: string; marks: Marks; sent?: RegisterLine[] }>({ day, marks: NONE })
  // Another day starts clean: marks left behind were discarded.
  if (edits.day !== day) setEdits({ day, marks: NONE })
  const live = edits.day === day && (!edits.sent || edits.sent === base)
  const marks = live ? edits.marks : NONE
  const lines = useMemo(() => base.map((l) => ({ ...l, ...marks.get(l.row.id) })), [base, marks])
  const change = useCallback(
    (id: string, patch: Partial<RegisterLine>) =>
      setEdits((prev) => {
        const kept = prev.day === day && (!prev.sent || prev.sent === base) ? prev.marks : NONE
        return { day, marks: new Map(kept).set(id, { ...kept.get(id), ...patch }) }
      }),
    [day, base],
  )
  const saved = useCallback(() => setEdits((prev) => ({ ...prev, sent: base })), [base])
  return { lines, change, saved, dirty: live && !edits.sent && marks.size > 0 }
}
