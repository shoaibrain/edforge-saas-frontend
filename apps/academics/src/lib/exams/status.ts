/**
 * Exam lifecycle words, tones and sentences (plan §4.2, §5.3.1). Copy keys
 * are keyed from→to (B20) so every confirm and button names the step it takes.
 */
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { EXAM_STATUS_PIPELINE } from '../../schemas/exam-state-machine'

export type ExamTone = 'neutral' | 'blue' | 'orange' | 'violet' | 'teal'

export const EXAM_STATUS_TONE: Record<ExamStatus, ExamTone> = {
  draft: 'neutral',
  scheduled: 'blue',
  in_progress: 'orange',
  closed: 'violet',
  published: 'teal',
}

export const EXAM_STATUSES: readonly ExamStatus[] = EXAM_STATUS_PIPELINE

/** 1–5 along draft → published. */
export function stepOf(status: ExamStatus): number {
  return EXAM_STATUS_PIPELINE.indexOf(status) + 1
}

export function nextStatus(status: ExamStatus): ExamStatus | null {
  const i = EXAM_STATUS_PIPELINE.indexOf(status)
  return i >= 0 && i < EXAM_STATUS_PIPELINE.length - 1 ? (EXAM_STATUS_PIPELINE[i + 1] ?? null) : null
}

/** The one back-edge each status has (scheduled → draft, in progress → scheduled). */
export function backStatus(status: ExamStatus): ExamStatus | null {
  if (status === 'scheduled') return 'draft'
  if (status === 'in_progress') return 'scheduled'
  return null
}

export type Transition = `${ExamStatus}_${ExamStatus}`

export function transitionKey(from: ExamStatus, to: ExamStatus): Transition {
  return `${from}_${to}`
}

/** `examModule.confirm.<from>_<to>` holds `title`, `body`, `cta` for each step. */
export function transitionCopyKey(from: ExamStatus, to: ExamStatus): string {
  return `examModule.confirm.${transitionKey(from, to)}`
}

export interface HeroContext {
  today: string
  /** Papers marked so far and papers expected (Σ students × papers), when known. */
  marked?: number | null
  expected?: number | null
  /** Result cards on the exam, when counted. */
  cardCount?: number | null
}

/** The hero's one sentence: an i18n key under `examModule.hero.sentence` and its values. */
export function heroSentence(exam: Pick<ExamResponseDto, 'status' | 'startDate' | 'endDate' | 'resultGenerationStatus' | 'updatedAt' | 'publishedAt'>, ctx: HeroContext): { key: string; values: Record<string, unknown> } {
  switch (exam.status) {
    case 'draft':
      return { key: 'draft', values: {} }
    case 'scheduled':
      return { key: 'scheduled', values: { date: exam.startDate } }
    case 'in_progress': {
      const endsToday = exam.endDate === ctx.today
      if (ctx.marked != null && ctx.expected) return { key: endsToday ? 'inProgressTodayMarked' : 'inProgressMarked', values: { date: exam.endDate, marked: ctx.marked, expected: ctx.expected } }
      return { key: endsToday ? 'inProgressToday' : 'inProgress', values: { date: exam.endDate } }
    }
    case 'closed':
      if (exam.resultGenerationStatus === 'failed') return { key: 'closedFailed', values: {} }
      if (exam.resultGenerationStatus === 'generated') return ctx.cardCount != null ? { key: 'closedReady', values: { count: ctx.cardCount } } : { key: 'closedReadyUncounted', values: {} }
      return { key: 'closedPending', values: {} }
    case 'published':
      return { key: 'published', values: { date: exam.publishedAt ?? exam.updatedAt } }
  }
}
