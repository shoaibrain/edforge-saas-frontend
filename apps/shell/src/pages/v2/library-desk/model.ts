import { formatGradeLabel } from '@edforge/types'

export interface Borrower {
  type: 'student' | 'staff'
  id: string
}

/** `student:<id>` or `staff:<id>`, the address form of the person at the desk. */
export function parseBorrower(value: string | null): Borrower | null {
  const [type, id] = (value ?? '').split(':')
  return (type === 'student' || type === 'staff') && id ? { type, id } : null
}

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export const gradeName = (code: string) => (/^\d+$/.test(code) ? `Grade ${code}` : formatGradeLabel(code))

/** "has 1 book, may take 1 more" */
export function holding(out: number, limit: number | undefined): string {
  const has = out === 0 ? 'has no books' : `has ${count(out, 'book')}`
  if (limit === undefined) return has
  const more = Math.max(limit - out, 0)
  return `${has}, may take ${more === 0 ? 'no more' : `${more} more`}`
}

/** "Friday, Feb 12" from "2027-02-12". */
export const dueDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
