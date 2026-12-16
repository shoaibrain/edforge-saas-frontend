/** The figure-parity marker (S3-21); see `Figure`. */
export type FigureName = 'owed' | 'late' | 'paidSoFar' | 'students' | 'classrooms' | 'marked' | 'classroomsTaken' | 'readyToPublish' | 'paymentsToday' | 'classroomsDue'

export function figureAttrs(name: FigureName, value: number | string): { 'data-testid': string; 'data-value': string } {
  return { 'data-testid': `figure-${name}`, 'data-value': String(value) }
}
