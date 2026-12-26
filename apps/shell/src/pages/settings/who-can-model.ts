import type { AccessChoices, AccessQuestion } from '@/services/access-choices.service'

export type HolderRole = 'Principal' | 'VicePrincipal' | 'Staff'

/** The school jobs each choice names, besides admins. */
export const CHOICE_ROLES: Record<string, readonly HolderRole[]> = {
  adminsOnly: [],
  principal: ['Principal'],
  vicePrincipal: ['Principal', 'VicePrincipal'],
  staff: ['Principal', 'VicePrincipal', 'Staff'],
}

export const QUESTION_GROUPS: ReadonlyArray<{ id: 'signIns' | 'school'; questions: readonly AccessQuestion[] }> = [
  { id: 'signIns', questions: ['staffSignIns'] },
  { id: 'school', questions: ['results', 'notices'] },
]

export type Picks = Partial<Record<AccessQuestion, string>>

type Question = AccessChoices['questions'][number]

export const chosen = (question: Question, picks: Picks): string => picks[question.question] ?? question.answer ?? question.default

/** What a save sends: only the questions that differ, with the default stored as no answer. */
export function changedAnswers(data: AccessChoices, picks: Picks): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  for (const question of data.questions) {
    const next = chosen(question, picks)
    if (next !== chosen(question, {})) out[question.question] = next === question.default ? null : next
  }
  return out
}

/** The first changed question that takes someone's job away, for the line above Save. */
export function firstLoss(data: AccessChoices, picks: Picks): { question: AccessQuestion; roles: HolderRole[] } | null {
  for (const question of data.questions) {
    const next = CHOICE_ROLES[chosen(question, picks)] ?? []
    const roles = (CHOICE_ROLES[chosen(question, {})] ?? []).filter((role) => !next.includes(role))
    if (roles.length > 0) return { question: question.question, roles }
  }
  return null
}
