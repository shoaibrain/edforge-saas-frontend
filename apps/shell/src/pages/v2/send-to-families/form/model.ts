import type { CreateGuardianFormDto, GuardianFormResponseDto, UpdateGuardianFormDto } from '@aibrains/shared-types'

export const MAX_QUESTIONS = 20

export type Kind = 'yes_no' | 'choice' | 'text'
export const KINDS: ReadonlyArray<{ id: Kind; label: string }> = [
  { id: 'yes_no', label: 'Yes or no' },
  { id: 'choice', label: 'One choice' },
  { id: 'text', label: 'Written answer' },
]

export interface DraftQuestion {
  id: string
  type: Kind
  label: string
  options: string[]
  required: boolean
}

export type Audience = 'school' | 'grades' | 'classrooms'

export interface FormDraft {
  title: string
  note: string
  dueDate: string
  audience: Audience
  gradeLevels: string[]
  sectionIds: string[]
  questions: DraftQuestion[]
  signature: boolean
}

export const emptyDraft = (): FormDraft => ({ title: '', note: '', dueDate: '', audience: 'school', gradeLevels: [], sectionIds: [], questions: [], signature: true })

export function draftOf(f: GuardianFormResponseDto): FormDraft {
  return {
    title: f.title,
    note: f.body ?? '',
    dueDate: f.dueDate.slice(0, 10),
    audience: f.sectionIds?.length ? 'classrooms' : f.gradeLevels?.length ? 'grades' : 'school',
    gradeLevels: f.gradeLevels ?? [],
    sectionIds: f.sectionIds ?? [],
    questions: f.questions.map((q) => ({ id: q.id, type: q.type, label: q.label, options: q.options ?? [], required: q.required ?? false })),
    signature: f.requiresSignature,
  }
}

export const newQuestion = (type: Kind, taken: readonly DraftQuestion[]): DraftQuestion => {
  let n = taken.length + 1
  while (taken.some((q) => q.id === `q${n}`)) n += 1
  return { id: `q${n}`, type, label: '', options: type === 'choice' ? ['', ''] : [], required: true }
}

const options = (q: DraftQuestion) => q.options.map((o) => o.trim()).filter(Boolean)

/** What still stops the form from being saved, in words; null when nothing does. */
export function blockedBy(d: FormDraft, today: string, publishing: boolean): string | null {
  if (!d.title.trim()) return 'Give the form a title.'
  if (!d.dueDate) return 'Choose the day families answer by.'
  if (publishing && d.dueDate < today) return 'The answer-by day has passed. Choose a later one.'
  if (d.audience === 'grades' && d.gradeLevels.length === 0) return 'Pick the grades that answer.'
  if (d.audience === 'classrooms' && d.sectionIds.length === 0) return 'Pick the classrooms that answer.'
  if (!d.signature && d.questions.length === 0) return 'Add a question or ask for a signature.'
  if (d.questions.some((q) => !q.label.trim())) return 'Write every question, or remove the empty one.'
  if (d.questions.some((q) => q.type === 'choice' && (options(q).length < 2 || new Set(options(q)).size !== options(q).length))) return 'A choice needs at least two different options.'
  return null
}

const questionsOf = (d: FormDraft) =>
  d.questions.map((q) => ({ id: q.id, type: q.type, label: q.label.trim(), required: q.required, ...(q.type === 'choice' && { options: options(q) }) }))

export function createBody(d: FormDraft, publish: boolean): CreateGuardianFormDto {
  return {
    title: d.title.trim(),
    ...(d.note.trim() && { body: d.note.trim() }),
    dueDate: d.dueDate,
    questions: questionsOf(d),
    requiresSignature: d.signature,
    ...(d.audience === 'grades' && { gradeLevels: d.gradeLevels }),
    ...(d.audience === 'classrooms' && { sectionIds: d.sectionIds }),
    publish,
  }
}

/** A published form takes only its title, note and answer-by day: families are answering the rest. */
export function updateBody(d: FormDraft, version: number, published: boolean, publish: boolean): UpdateGuardianFormDto {
  const words = { title: d.title.trim(), body: d.note.trim() || null, dueDate: d.dueDate, version }
  if (published) return words
  return {
    ...words,
    questions: questionsOf(d),
    requiresSignature: d.signature,
    gradeLevels: d.audience === 'grades' ? d.gradeLevels : null,
    sectionIds: d.audience === 'classrooms' ? d.sectionIds : null,
    ...(publish && { action: 'publish' as const }),
  }
}
