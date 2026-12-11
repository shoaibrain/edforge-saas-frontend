export interface BellBlock {
  id: string
  name: string
  /** HH:MM */
  startTime: string
  /** HH:MM */
  endTime: string
  periodType: string
  isAcademic?: boolean
}

export const BREAK_TYPES: readonly string[] = ['lunch', 'recess', 'passing']

export const isBreak = (block: Pick<BellBlock, 'periodType'>) => BREAK_TYPES.includes(block.periodType)

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export function toTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

export const lengthOf = (block: Pick<BellBlock, 'startTime' | 'endTime'>) =>
  toMinutes(block.endTime) - toMinutes(block.startTime)

export const snap = (minutes: number, step: number) => Math.round(minutes / step) * step

/**
 * Moves the boundary after block `index` by `delta` minutes: that block's end
 * and the next block's start move together, and neither may fall below `step`.
 */
export function moveBoundary<T extends BellBlock>(blocks: readonly T[], index: number, delta: number, step = 5): T[] {
  const before = blocks[index]
  if (!before || delta === 0) return [...blocks]
  const after = blocks[index + 1]
  const end = toMinutes(before.endTime)
  let next = snap(end + delta, step)
  next = Math.max(next, toMinutes(before.startTime) + step)
  if (after) next = Math.min(next, toMinutes(after.endTime) - step)
  const moved = next - end
  if (moved === 0) return [...blocks]
  return blocks.map((block, i) => {
    if (i === index) return { ...block, endTime: toTime(next) }
    if (i === index + 1) return { ...block, startTime: toTime(toMinutes(block.startTime) + moved) }
    return block
  })
}

/** Changes one block's length; every later block shifts by the same amount. */
export function resizeBlock<T extends BellBlock>(blocks: readonly T[], id: string, delta: number, step = 5): T[] {
  const index = blocks.findIndex((b) => b.id === id)
  const target = blocks[index]
  if (!target) return [...blocks]
  const length = Math.max(step, lengthOf(target) + delta)
  const moved = length - lengthOf(target)
  if (moved === 0) return [...blocks]
  return blocks.map((block, i) => {
    if (i < index) return block
    if (i === index) return { ...block, endTime: toTime(toMinutes(block.startTime) + length) }
    return { ...block, startTime: toTime(toMinutes(block.startTime) + moved), endTime: toTime(toMinutes(block.endTime) + moved) }
  })
}

export type FitIssue =
  | { kind: 'overlap'; a: string; b: string; minutes: number }
  | { kind: 'gap'; a: string; b: string; minutes: number }
  | { kind: 'startsEarly'; minutes: number }
  | { kind: 'startsLate'; minutes: number }
  | { kind: 'endsLate'; minutes: number }
  | { kind: 'endsEarly'; minutes: number }

export interface FitCheck {
  start: string
  end: string
  periods: number
  breaks: number
  issues: FitIssue[]
  /** No overlap, no gap, and the blocks fill dayStart to dayEnd. */
  exact: boolean
}

export function checkFit(blocks: readonly BellBlock[], dayStart?: string, dayEnd?: string): FitCheck {
  const sorted = [...blocks].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
  const issues: FitIssue[] = []
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!
    const cur = sorted[i]!
    const diff = toMinutes(cur.startTime) - toMinutes(prev.endTime)
    if (diff < 0) issues.push({ kind: 'overlap', a: prev.name, b: cur.name, minutes: -diff })
    else if (diff > 0) issues.push({ kind: 'gap', a: prev.name, b: cur.name, minutes: diff })
  }
  const start = sorted[0]?.startTime ?? dayStart ?? '00:00'
  const end = sorted.reduce((max, b) => (toMinutes(b.endTime) > toMinutes(max) ? b.endTime : max), start)
  if (dayStart && sorted.length) {
    const early = toMinutes(dayStart) - toMinutes(start)
    if (early > 0) issues.push({ kind: 'startsEarly', minutes: early })
    else if (early < 0) issues.push({ kind: 'startsLate', minutes: -early })
  }
  if (dayEnd && sorted.length) {
    const over = toMinutes(end) - toMinutes(dayEnd)
    if (over > 0) issues.push({ kind: 'endsLate', minutes: over })
    else if (over < 0) issues.push({ kind: 'endsEarly', minutes: -over })
  }
  const breaks = sorted.filter(isBreak).length
  return { start, end, periods: sorted.length - breaks, breaks, issues, exact: sorted.length > 0 && issues.length === 0 }
}

/** Where a time sits between `from` and `to`, 0 to 1. */
export function fraction(time: string | number, from: number, to: number): number {
  const minutes = typeof time === 'number' ? time : toMinutes(time)
  if (to <= from) return 0
  return Math.max(0, Math.min(1, (minutes - from) / (to - from)))
}
