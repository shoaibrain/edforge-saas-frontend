/**
 * A homeroom teacher's own class on Today ("Your class, 8 B"): who is absent
 * and who came in late, from today's marks and the leave families asked for.
 * Neutral words only: who asked and the student's pronoun aren't read, so they
 * are never guessed.
 */
import { clock, plural } from './words'

export interface ClassMark {
  studentId: string
  studentName?: string
  status: 'present' | 'absent' | 'late' | 'excused' | string
  /** "HH:MM" */
  checkInTime?: string
}

export interface FamilyLeave {
  studentId: string
  fromDate: string
  toDate: string
  category: string
  status: string
  /** ISO instant. */
  requestedAt?: string
}

interface YourClassRow {
  key: string
  studentId: string
  name: string
  sub: string
  warning?: boolean
  /** Absent with no leave request known for today. */
  unexplained?: boolean
}

export interface YourClassView {
  title: string
  summary: string
  rows: YourClassRow[]
  foot: string
}

const KIND: Record<string, string> = { sick: 'sick leave', family: 'family leave', travel: 'travel leave' }
const short = (sectionName: string) => sectionName.replace(/^Grade\s+/, '')

export function yourClass(o: {
  sectionName: string
  studentCount: number
  /** The class's roster: a student with no mark but leave for today is away. */
  roster: readonly { studentId: string; studentName?: string }[]
  marks: readonly ClassMark[]
  /** Undefined until the leave read succeeds: nobody is said to have sent no note before that. */
  leave: readonly FamilyLeave[] | undefined
  today: string
  /** "HH:MM" from an ISO instant, in the school's zone. */
  timeOf: (iso: string) => string
}): YourClassView | null {
  if (o.marks.length === 0) return null
  const leaveOf = new Map((o.leave ?? []).filter((l) => l.status !== 'declined' && l.status !== 'cancelled' && l.fromDate <= o.today && o.today <= l.toDate).map((l) => [l.studentId, l]))
  const marked = new Map(o.marks.map((m) => [m.studentId, m]))
  const asked = (l: FamilyLeave) => {
    const kind = KIND[l.category] ?? 'leave'
    return l.requestedAt ? `${kind} asked at ${clock(o.timeOf(l.requestedAt))}` : `${kind} asked`
  }

  const absent: YourClassRow[] = []
  for (const s of o.roster) {
    if (!s.studentName) continue
    const m = marked.get(s.studentId)
    const l = leaveOf.get(s.studentId)
    if (m?.status === 'absent' || m?.status === 'excused' || (!m && l)) {
      absent.push(l
        ? { key: s.studentId, studentId: s.studentId, name: s.studentName, sub: `Absent · ${asked(l)}` }
        : o.leave
          ? { key: s.studentId, studentId: s.studentId, name: s.studentName, sub: 'Absent, no note yet', warning: true, unexplained: true }
          : { key: s.studentId, studentId: s.studentId, name: s.studentName, sub: 'Absent', unexplained: true })
    }
  }
  // The ones nobody has explained come first.
  absent.sort((a, b) => Number(!!b.warning) - Number(!!a.warning))
  const late = o.marks.filter((m): m is ClassMark & { studentName: string } => m.status === 'late' && !!m.studentName).map((m) => ({
    key: m.studentId, studentId: m.studentId, name: m.studentName, sub: m.checkInTime ? `Late, in at ${clock(m.checkInTime)}` : 'Late',
  }))

  const said = [
    absent.length > 0 && `${plural(absent.length, 'is', 'are')} absent today`,
    late.length > 0 && `${late.length} came in late`,
  ].filter(Boolean)
  // A full class isn't drawn yet: the block stays off rather than invent its words.
  if (said.length === 0) return null
  return {
    title: `Your class, ${short(o.sectionName)}`,
    summary: `${said.join(' and ')}.`,
    rows: [...absent, ...late].slice(0, 5),
    foot: plural(o.studentCount, 'student'),
  }
}
