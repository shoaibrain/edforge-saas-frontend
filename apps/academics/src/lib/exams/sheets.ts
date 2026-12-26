/**
 * The score sheets of one paper in one class (a sheet per part). The server
 * says where each stands and what the reader may do to it; the page offers
 * only that.
 */
import type { ScoreSheetResponseDto } from '@aibrains/shared-types'

/**
 * The names the sheet list carries beside its ids (server, ahead of the published
 * types): the class's teachers, and who sent and checked a sheet.
 */
export type NamedSheet = ScoreSheetResponseDto & {
  teachers?: readonly { staffId: string; name: string }[]
  submittedByName?: string
  checkedByName?: string
}

export const STAGES = ['entering', 'submitted', 'checked', 'locked'] as const
export type Stage = (typeof STAGES)[number]

/** The paper is only as far as its furthest-behind part. */
export function stageOf(sheets: readonly ScoreSheetResponseDto[]): Stage {
  return STAGES[Math.min(...sheets.map((s) => STAGES.indexOf(s.state)))] ?? 'entering'
}

/** May the reader type in this part now? A part with no sheet is not this class's to type. */
export function partOpen(sheets: readonly ScoreSheetResponseDto[], code: string): boolean {
  return sheets.some((s) => s.part === code && s.allowed.includes('edit'))
}

export function toSend(sheets: readonly ScoreSheetResponseDto[]): ScoreSheetResponseDto[] {
  return sheets.filter((s) => s.allowed.includes('submit'))
}

/** The note a checker sent a part back with, while it is still being redone. */
export function returnedNote(sheets: readonly ScoreSheetResponseDto[]): ScoreSheetResponseDto | undefined {
  return sheets.find((s) => s.state === 'entering' && !!s.returnNote)
}

/** The latest time any part was sent. */
export function sentAt(sheets: readonly ScoreSheetResponseDto[]): string | undefined {
  return sheets.map((s) => s.submittedAt).filter((x): x is string => !!x).sort().at(-1)
}
