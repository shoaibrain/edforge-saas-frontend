import type { GuardianForm, GuardianFormAnswers } from '@edforge/api-client/school-life'

export type DraftAnswers = Record<string, boolean | string>

export interface FormDraft {
  answers: DraftAnswers
  signatureName: string
}

/** The questions a family must still answer before it can send. */
export function missingRequired(form: Pick<GuardianForm, 'questions'>, answers: DraftAnswers): string[] {
  return form.questions.filter((q) => q.required && !isAnswered(answers[q.id])).map((q) => q.id)
}

function isAnswered(v: boolean | string | undefined): boolean {
  return typeof v === 'boolean' || (typeof v === 'string' && v.trim().length > 0)
}

/** Why Send is not ready yet, in the order the page reads; null when ready. */
export function notReady(form: Pick<GuardianForm, 'questions' | 'requiresSignature'>, draft: FormDraft): 'answers' | 'signature' | null {
  if (missingRequired(form, draft.answers).length) return 'answers'
  if (form.requiresSignature && draft.signatureName.trim().length < 2) return 'signature'
  return null
}

/** The PUT body: only answered questions, blank text left out, the version when changing an earlier answer. */
export function buildAnswerBody(form: Pick<GuardianForm, 'questions' | 'requiresSignature'>, draft: FormDraft, earlier?: Pick<GuardianFormAnswers, 'version'>) {
  const answers: DraftAnswers = {}
  for (const q of form.questions) {
    const v = draft.answers[q.id]
    if (typeof v === 'boolean') answers[q.id] = v
    else if (typeof v === 'string' && v.trim()) answers[q.id] = v.trim()
  }
  return {
    answers,
    ...(form.requiresSignature ? { signatureName: draft.signatureName.trim() } : {}),
    ...(earlier ? { version: earlier.version } : {}),
  }
}

/** How many answers differ from the ones sent earlier. */
export function changedCount(form: Pick<GuardianForm, 'questions'>, draft: DraftAnswers, earlier: Record<string, boolean | string>): number {
  return form.questions.filter((q) => draft[q.id] !== earlier[q.id] && (draft[q.id] !== undefined || earlier[q.id] !== undefined)).length
}

/** A form is open for answers while published. */
export function isOpen(form: Pick<GuardianForm, 'status'>): boolean {
  return form.status === 'published'
}
