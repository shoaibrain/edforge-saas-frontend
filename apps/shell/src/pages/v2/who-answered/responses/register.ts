import type { Child } from './model'

export interface Cell {
  sectionId: string
  name: string
  done: number
  total: number
}

const GRADE_AND_ROOM = /^(.+?)\s+([A-Za-z])$/

const gradeWord = (grade: string) => (/^\d+$/.test(grade) ? `Grade ${grade}` : grade === 'K' || grade === 'KG' ? 'Kindergarten' : grade)

/** The whole school as a register: grades down, their classrooms across (design forms/responses, big). */
export function register(groups: ReadonlyArray<{ sectionId: string; name: string; children: readonly Child[] }>) {
  const rows = new Map<string, Map<string, Cell>>()
  const columns = new Set<string>()
  const cells: Cell[] = []
  for (const g of groups) {
    const [, grade = g.name, room = ''] = GRADE_AND_ROOM.exec(g.name) ?? []
    const cell = { sectionId: g.sectionId, name: g.name, done: g.children.filter((c) => c.answer).length, total: g.children.length }
    cells.push(cell)
    columns.add(room)
    rows.set(grade, (rows.get(grade) ?? new Map<string, Cell>()).set(room, cell))
  }
  const answered = cells.reduce((n, c) => n + c.done, 0)
  const total = cells.reduce((n, c) => n + c.total, 0)
  const behind = cells.filter((c) => c.done < c.total).sort((a, b) => a.done / a.total - b.done / b.total)[0]
  return {
    columns: [...columns].sort(),
    // Kindergarten first, then the grades by number.
    rows: [...rows].sort(([a], [b]) => (Number(a) || 0) - (Number(b) || 0)).map(([grade, byRoom]) => ({ grade, label: gradeWord(grade), byRoom })),
    answered,
    total,
    behind,
  }
}
