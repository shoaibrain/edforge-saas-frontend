import { GUARDIAN_FORM_MAX_QUESTIONS, type CreateGuardianFormDto, type GuardianFormQuestionType, type UpdateGuardianFormDto } from '@aibrains/shared-types'
import type { GuardianForm } from '@edforge/api-client/school-life'

export interface QuestionDraft {
  id: string
  type: GuardianFormQuestionType
  label: string
  options: string[]
  required: boolean
}

export interface FormDraft {
  title: string
  body: string
  dueDate: string
  requiresSignature: boolean
  /** None chosen means every family. */
  gradeLevels: string[]
  questions: QuestionDraft[]
}

export const EMPTY_DRAFT: FormDraft = { title: '', body: '', dueDate: '', requiresSignature: false, gradeLevels: [], questions: [] }

export function draftFromForm(form: GuardianForm): FormDraft {
  return {
    title: form.title,
    body: form.body ?? '',
    dueDate: form.dueDate,
    requiresSignature: form.requiresSignature,
    gradeLevels: form.gradeLevels ?? [],
    questions: form.questions.map((q) => ({ id: q.id, type: q.type, label: q.label, options: q.options ?? [], required: q.required })),
  }
}

export const canAddQuestion = (draft: Pick<FormDraft, 'questions'>) => draft.questions.length < GUARDIAN_FORM_MAX_QUESTIONS

export function newQuestion(draft: Pick<FormDraft, 'questions'>, type: GuardianFormQuestionType): QuestionDraft {
  const used = new Set(draft.questions.map((q) => q.id))
  let n = draft.questions.length + 1
  while (used.has(`q${n}`)) n += 1
  return { id: `q${n}`, type, label: '', options: type === 'choice' ? ['', ''] : [], required: false }
}

export type QuestionProblem = 'label' | 'options' | 'optionsDiffer'

export interface DraftProblems {
  title: boolean
  due: 'missing' | 'past' | null
  empty: boolean
  questions: Record<string, QuestionProblem>
  count: number
}

/** What stops this form from being published, ready for the page to name; `count` is zero when it can go. */
export function draftProblems(draft: FormDraft, today: string): DraftProblems {
  const questions: Record<string, QuestionProblem> = {}
  for (const q of draft.questions) {
    if (!q.label.trim()) questions[q.id] = 'label'
    else if (q.type === 'choice') {
      const opts = q.options.map((o) => o.trim()).filter(Boolean)
      if (opts.length < 2) questions[q.id] = 'options'
      else if (new Set(opts).size !== opts.length) questions[q.id] = 'optionsDiffer'
    }
  }
  const title = !draft.title.trim()
  const due = !draft.dueDate ? 'missing' : draft.dueDate < today ? 'past' : null
  const empty = draft.questions.length === 0 && !draft.requiresSignature
  return { title, due, empty, questions, count: Number(title) + Number(!!due) + Number(empty) + Object.keys(questions).length }
}

const cleanQuestions = (draft: FormDraft) =>
  draft.questions.map((q) => ({
    id: q.id,
    type: q.type,
    label: q.label.trim(),
    ...(q.type === 'choice' ? { options: q.options.map((o) => o.trim()).filter(Boolean) } : {}),
    required: q.required,
  }))

export function toCreateBody(draft: FormDraft, publish: boolean): CreateGuardianFormDto {
  return {
    title: draft.title.trim(),
    ...(draft.body.trim() ? { body: draft.body.trim() } : {}),
    dueDate: draft.dueDate,
    questions: cleanQuestions(draft),
    requiresSignature: draft.requiresSignature,
    ...(draft.gradeLevels.length ? { gradeLevels: draft.gradeLevels } : {}),
    publish,
  }
}

/** Questions and the signature only go while the form is a draft: the server refuses them once published. */
export function toUpdateBody(draft: FormDraft, version: number, opts: { locked: boolean; action?: 'publish' | 'close' }): UpdateGuardianFormDto {
  return {
    title: draft.title.trim(),
    body: draft.body.trim() ? draft.body.trim() : null,
    dueDate: draft.dueDate,
    gradeLevels: draft.gradeLevels.length ? draft.gradeLevels : null,
    ...(opts.locked ? {} : { questions: cleanQuestions(draft), requiresSignature: draft.requiresSignature }),
    ...(opts.action ? { action: opts.action } : {}),
    version,
  }
}

/** Move a question up (-1) or down (+1); stays put at the ends. */
export function moveQuestion(questions: readonly QuestionDraft[], index: number, by: -1 | 1): QuestionDraft[] {
  const to = index + by
  if (to < 0 || to >= questions.length) return [...questions]
  const next = [...questions]
  const [q] = next.splice(index, 1)
  next.splice(to, 0, q)
  return next
}
