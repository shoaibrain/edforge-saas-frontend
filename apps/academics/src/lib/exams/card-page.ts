/** A report card drawn small, for the stacks: the exam, the student and what the server graded. */
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { cardLines } from './cards'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function cardPage(card: ResultCardResponseDto, title: string, exam: string): string {
  const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${esc(words)}</text>`
  const rows = cardLines(card)
    .slice(0, 12)
    .map((l, i) => {
      const y = 230 + i * 44
      const share = l.absent || !l.max ? 0 : Math.max(0, Math.min(1, l.marks / l.max))
      return `${text(48, y, 22, l.name)}<rect x="270" y="${y - 14}" width="320" height="12" rx="6" fill="gainsboro"/><rect x="270" y="${y - 14}" width="${Math.round(320 * share)}" height="12" rx="6" fill="midnightblue"/>${text(632, y, 22, l.grade, 'text-anchor="end"')}`
    })
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 880" font-family="system-ui, sans-serif" fill="black"><rect width="680" height="880" fill="white"/><rect width="680" height="96" fill="midnightblue"/>${text(48, 46, 28, title, 'fill="white" font-weight="700"')}${text(48, 76, 18, exam, 'fill="white"')}${text(48, 156, 30, card.studentIdentity?.legalName ?? '', 'font-weight="700"')}${rows}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
