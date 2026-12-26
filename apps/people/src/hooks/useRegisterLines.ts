/**
 * The register's lines: the day as last read, with this person's own changes
 * kept on top. A reread (someone else saved the day) replaces what they didn't
 * touch and leaves what they did.
 */
import { useCallback, useMemo, useState } from 'react'
import type { RegisterLine } from '../lib/people'

type Marks = ReadonlyMap<string, Partial<RegisterLine>>
const NONE: Marks = new Map()
interface Edits {
  day: string
  marks: Marks
  sent?: { base: RegisterLine[]; marks: Marks }
}

/** The changes still to show over `base`: once a sent save has been read back, only the ones made since. */
function kept({ marks, sent }: Edits, base: RegisterLine[]): Marks {
  if (!sent || sent.base === base) return marks
  return new Map([...marks].filter(([id, m]) => sent.marks.get(id) !== m))
}

export function useRegisterLines(base: RegisterLine[], day: string) {
  // `sent` is what a save took with it: the next read holds those changes, not ones made after.
  const [edits, setEdits] = useState<Edits>({ day, marks: NONE })
  // Another day starts clean: marks left behind were discarded.
  if (edits.day !== day) setEdits({ day, marks: NONE })
  const marks = edits.day === day ? kept(edits, base) : NONE
  const lines = useMemo(() => base.map((l) => ({ ...l, ...marks.get(l.row.id) })), [base, marks])
  const change = useCallback(
    (id: string, patch: Partial<RegisterLine>) =>
      setEdits((prev) => {
        const before = prev.day === day ? kept(prev, base) : NONE
        return { day, marks: new Map(before).set(id, { ...before.get(id), ...patch }), sent: prev.day === day ? prev.sent : undefined }
      }),
    [day, base],
  )
  // Called from the render that sent the save, so `marks` is what went.
  const saved = useCallback(() => setEdits((prev) => ({ ...prev, sent: { base, marks } })), [base, marks])
  const dirty = [...marks].some(([id, m]) => edits.sent?.marks.get(id) !== m)
  return { lines, change, saved, dirty }
}
