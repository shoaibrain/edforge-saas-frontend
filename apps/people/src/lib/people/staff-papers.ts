/**
 * A staff member's papers (design 2.0, documents/staff-papers): which paper
 * comes first, how long each still runs, and how big each stands on the shelf.
 */
import { canUploadDocument, DOCUMENT_TYPE_CATALOG, type DocumentActorRole, type DocumentTypeId, type RecordDocumentResponseDto } from '@aibrains/shared-types'
import { ratioOf } from '@edforge/ui'
import { daysFrom } from './staff-profile'

export type StaffPaper = RecordDocumentResponseDto

/** The kinds the Add panel offers, in its order; also the order papers stand in. */
const PAPER_KINDS = ['licence', 'staff_id_copy', 'qualification', 'appointment_letter', 'staff_photo'] as const
export type PaperKind = (typeof PAPER_KINDS)[number]

/** The outline and the proportions each kind is drawn with. */
const DRAWN_AS: Record<string, string> = { licence: 'license', staff_id_copy: 'socialcard', qualification: 'diploma', appointment_letter: 'contract', staff_photo: 'photo' }
export const drawnAs = (type: string) => DRAWN_AS[type] ?? 'other'

const SHELF_ORDER: readonly string[] = ['licence', 'staff_id_copy', 'appointment_letter', 'qualification', 'staff_photo']
const rank = (type: string) => (SHELF_ORDER.indexOf(type) + 1 || SHELF_ORDER.length + 1)

/** The first warning comes 60 days before a paper runs out. */
export const WARN_DAYS = 60

/** Days a paper still runs; below zero once it has run out. */
export const daysLeft = (paper: Pick<StaffPaper, 'expiresOn'>, today: string) => (paper.expiresOn ? daysFrom(today, paper.expiresOn) : undefined)

export const mayAdd = (roles: readonly DocumentActorRole[]) => PAPER_KINDS.filter((kind) => canUploadDocument(kind, roles))
export const mayChange = (type: string, roles: readonly DocumentActorRole[]) => type in DOCUMENT_TYPE_CATALOG && canUploadDocument(type as DocumentTypeId, roles)

const sameName = (a: StaffPaper, b: StaffPaper) => a.documentType === b.documentType && (a.documentTitle ?? '') === (b.documentTitle ?? '')

/** A paper already on file that a later copy of itself replaces: it has nothing left to warn about. */
const renewed = (paper: StaffPaper, all: readonly StaffPaper[]) =>
  all.some((other) => other !== paper && other.status === 'ready' && sameName(other, paper) && (other.expiresOn ?? '') > (paper.expiresOn ?? ''))

/** The paper on file that runs out first within the warning, or has run out. */
export function paperToRenew(papers: readonly StaffPaper[], today: string): StaffPaper | undefined {
  return papers
    .filter((p) => p.status === 'ready' && p.expiresOn && daysLeft(p, today)! <= WARN_DAYS && !renewed(p, papers))
    .sort((a, b) => a.expiresOn!.localeCompare(b.expiresOn!))[0]
}

/** The shelf: a file still being checked or kept apart, then the paper to renew, then by kind. A file never finished sending is not a paper. */
export function onShelf(papers: readonly StaffPaper[], today: string): StaffPaper[] {
  const first = paperToRenew(papers, today)
  const place = (p: StaffPaper) => (p.status !== 'ready' ? -1 : p === first ? 0 : rank(p.documentType))
  return papers.filter((p) => p.status !== 'pending').sort((a, b) => place(a) - place(b))
}

/** The same paper on file that `paper` renews. */
export const renews = (paper: StaffPaper, all: readonly StaffPaper[]) => all.find((p) => p !== paper && p.status === 'ready' && !!p.expiresOn && p.documentType === paper.documentType)

const wide = (type: string | undefined) => !type || ratioOf(drawnAs(type)) > 1

/** Cards and diplomas lie wide, pages stand tall; all in a row stand on one line. On a phone two wide ones side by side need no height above them. */
export function tileSize(types: readonly string[], i: number, tall: number, phoneWide?: number) {
  if (!wide(types[i])) return { size: { h: tall } }
  if (phoneWide === undefined) return { size: { w: Math.round(tall * 1.06) }, stand: tall }
  return { size: { w: phoneWide }, stand: wide(types[i ^ 1]) ? undefined : tall }
}
