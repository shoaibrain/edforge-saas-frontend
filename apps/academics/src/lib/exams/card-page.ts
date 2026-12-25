/** A report card drawn small, for the stacks: the school, the student and what the server graded. */
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { cardLines } from './cards'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface CardPageWords {
  /** The school's name; empty while it isn't read. */
  school: string
  /** "Report card · Fall term exams" */
  heading: string
  /** Who signs, under the two lines. */
  signs: [string, string]
}

export function cardPage(card: ResultCardResponseDto, { school, heading, signs }: CardPageWords): string {
  const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${esc(words)}</text>`
  const rows = cardLines(card)
    .slice(0, 12)
    .map((l, i) => {
      const y = 230 + i * 44
      const share = l.absent || !l.max ? 0 : Math.max(0, Math.min(1, l.marks / l.max))
      return `${text(48, y, 22, l.name)}<rect x="270" y="${y - 14}" width="320" height="12" rx="6" fill="gainsboro"/><rect x="270" y="${y - 14}" width="${Math.round(320 * share)}" height="12" rx="6" fill="midnightblue"/>${text(632, y, 22, l.grade, 'text-anchor="end"')}`
    })
    .join('')
  const crest = '<rect x="44" y="24" width="52" height="52" rx="8" fill="white"/><path d="M70 32l18 7v13c0 12-8 18-18 22-10-4-18-10-18-22V39z" fill="midnightblue"/>'
  const sign = (x: number, who: string) => `<line x1="${x}" y1="806" x2="${x + 240}" y2="806" stroke="gray" stroke-width="2"/>${text(x, 834, 18, who)}`
  const head = school ? `${text(116, 48, 28, school, 'fill="white" font-weight="700"')}${text(116, 76, 18, heading, 'fill="white"')}` : text(116, 58, 24, heading, 'fill="white" font-weight="700"')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 880" font-family="system-ui, sans-serif" fill="black"><rect width="680" height="880" fill="white"/><rect width="680" height="100" fill="midnightblue"/>${crest}${head}${text(48, 156, 30, card.studentIdentity?.legalName ?? '', 'font-weight="700"')}${rows}${sign(48, signs[0])}${sign(392, signs[1])}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
