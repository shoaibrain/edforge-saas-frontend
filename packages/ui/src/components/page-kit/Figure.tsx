/**
 * A shared figure, marked for the figure-parity spec (S3-21): one
 * number shown in two places must be the same number. `name` is the
 * glossary word (owed, late, paidSoFar, students, classesMarked,
 * readyToPublish, paymentsToday, classroomsDue); `value` is the raw figure the text was formatted from,
 * so a figure written "2.0 crore" on a phone and "NPR 2,00,00,000" on a
 * desktop still compares. No visual change.
 */
import type { ReactNode } from 'react'
import { figureAttrs, type FigureName } from './figure-attrs'

export function Figure({ name, value, children }: { name: FigureName; value: number | string | null | undefined; children: ReactNode }) {
  if (value === null || value === undefined) return <>{children}</>
  return <span {...figureAttrs(name, value)}>{children}</span>
}
