import type { GuardianForm } from '@edforge/api-client/school-life'

/** Open forms with a child who hasn't answered, soonest due first; the rest after. */
export function splitForms(forms: readonly GuardianForm[]): { toAnswer: GuardianForm[]; answered: GuardianForm[] } {
  const open = forms.filter((f) => f.status !== 'draft')
  const owes = (f: GuardianForm) => f.status === 'published' && (f.children ?? []).some((c) => !c.submittedAt)
  return {
    toAnswer: open.filter(owes).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    answered: open.filter((f) => !owes(f)).sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
  }
}
