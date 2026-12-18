import type { GuardianForm, GuardianFormAnswers } from '@edforge/api-client/school-life'

type Question = GuardianForm['questions'][number]

export interface QuestionSummary {
  question: Question
  /** yes_no: yes and no; choice: one count per option, in option order. */
  counts: { label: string; n: number }[]
  /** text: who wrote what, blank answers left out. */
  written: { studentId: string; text: string; signedBy?: string }[]
  answered: number
}

/** Each question summed up in its own shape, from the responses read so far. */
export function summarize(form: Pick<GuardianForm, 'questions'>, responses: readonly GuardianFormAnswers[], words: { yes: string; no: string }): QuestionSummary[] {
  return form.questions.map((question) => {
    const values = responses.map((r) => ({ r, v: r.answers[question.id] })).filter((x) => x.v !== undefined && x.v !== '')
    if (question.type === 'yes_no') {
      return { question, counts: [{ label: words.yes, n: values.filter((x) => x.v === true).length }, { label: words.no, n: values.filter((x) => x.v === false).length }], written: [], answered: values.length }
    }
    if (question.type === 'choice') {
      return { question, counts: (question.options ?? []).map((label) => ({ label, n: values.filter((x) => x.v === label).length })), written: [], answered: values.length }
    }
    return {
      question,
      counts: [],
      written: values.filter((x) => typeof x.v === 'string').map((x) => ({ studentId: x.r.studentId, text: x.v as string, signedBy: x.r.signature?.name })),
      answered: values.length,
    }
  })
}

/** "58 of 71 said yes · 6 said no · 7 haven't answered" from the first yes/no question, or just who answered. */
export function leadCounts(summaries: readonly QuestionSummary[], answered: number, missing: number) {
  const first = summaries.find((s) => s.question.type === 'yes_no')
  return { total: answered + missing, answered, missing, yes: first?.counts[0]?.n, no: first?.counts[1]?.n, question: first?.question.label }
}
