/**
 * A bus's papers (people/transport/vehicles): the newest of each kind, how long
 * it has, and which bus needs someone first.
 */
import type { RecordDocumentResponseDto } from '@aibrains/shared-types'

/** The three the page draws for every bus, in its order. */
const BUS_PAPERS = ['vehicle_registration', 'vehicle_insurance', 'vehicle_inspection'] as const
type BusPaper = (typeof BUS_PAPERS)[number]

/** The server's second expiry warning (`EXPIRY_WARN_STAGES`): from here the paper is drawn as running out. */
const SOON_DAYS = 30

export interface PaperLine {
  kind: BusPaper
  state: 'ok' | 'soon' | 'expired' | 'missing'
  /** Days from today to the end date; absent for a paper with no date or none on file. */
  days?: number
  doc?: RecordDocumentResponseDto
}

const DAY = 86_400_000
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY)

export function paperLines(docs: readonly RecordDocumentResponseDto[], today: string): PaperLine[] {
  return BUS_PAPERS.map((kind) => {
    // An upload that never arrived, or that the scan held back, is not a paper on file.
    const on = docs.filter((d) => d.documentType === kind && (d.status === 'ready' || d.status === 'scanning'))
    const doc = on.sort((a, b) => (b.expiresOn ?? '').localeCompare(a.expiresOn ?? '') || b.uploadedAt.localeCompare(a.uploadedAt))[0]
    if (!doc) return { kind, state: 'missing' }
    if (!doc.expiresOn) return { kind, state: 'ok', doc }
    const days = daysBetween(today, doc.expiresOn)
    return { kind, state: days < 0 ? 'expired' : days <= SOON_DAYS ? 'soon' : 'ok', days, doc }
  })
}

/** The paper a bus is waiting on: the one with the fewest days among those run out or running out. */
export function duePaper(lines: readonly PaperLine[]): PaperLine | undefined {
  return lines.filter((l) => l.state === 'soon' || l.state === 'expired').sort((a, b) => (a.days ?? 0) - (b.days ?? 0))[0]
}
