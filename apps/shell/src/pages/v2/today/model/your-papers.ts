/**
 * "Your papers" on a staff member's Today: each of their own papers that runs
 * out within 60 days, soonest first (rulebook PC-4). After the date it is a
 * problem for the office, not a reminder here, and the design draws nothing
 * for it on Today, so it stays off.
 */
import { plural } from './words'

export const PAPERS_TITLE = 'Your papers'
const WARN_DAYS = 60
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface OwnPaper {
  documentId: string
  documentTitle?: string
  expiresOn?: string
}

export interface PaperRow {
  key: string
  title: string
  sub: string
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

function shortDate(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}

function own(title: string): string {
  return `Your ${title.charAt(0).toLowerCase()}${title.slice(1)}`
}

export function yourPapers(papers: readonly OwnPaper[] | undefined, today: string): PaperRow[] {
  return (papers ?? [])
    .flatMap((p) => {
      if (!p.expiresOn || !p.documentTitle) return []
      const left = dayNumber(p.expiresOn) - dayNumber(today)
      return left >= 1 && left <= WARN_DAYS ? [{ p, left }] : []
    })
    .sort((a, b) => a.left - b.left)
    .map(({ p, left }) => ({
      key: p.documentId,
      title: `${own(p.documentTitle!)} runs out ${shortDate(p.expiresOn!)}`,
      sub: `In ${plural(left, 'day')} · the school needs the renewed one on file`,
    }))
}
