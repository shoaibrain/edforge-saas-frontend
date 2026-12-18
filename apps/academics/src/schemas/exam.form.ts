/** Archetype exam-pattern keys are free-form strings (e.g. 'midterm'); title-case for display. */
export function humanizeExamType(value: string): string {
  return value
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
