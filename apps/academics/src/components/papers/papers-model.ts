import type { Paper, PaperKind } from '@edforge/api-client/school-life'

/** Offered when adding; a counselor's note is written elsewhere. */
export const ADDABLE_KINDS: readonly PaperKind[] = ['birth_certificate', 'transfer_certificate', 'admission_form', 'photo', 'guardian_id', 'medical', 'other']
export const NUMBERED_KINDS: readonly PaperKind[] = ['birth_certificate', 'transfer_certificate']
export const PAPER_MAX_BYTES = 20 * 1024 * 1024
export const PAPER_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const
export const PHOTO_TYPES = ['image/png', 'image/jpeg'] as const

/** Width over height of the paper as it is drawn: a photo is nearly square, the rest are A4. */
export const paperRatio = (kind: PaperKind): number => (kind === 'photo' ? 0.778 : 0.707)

export const MANAGER_ROLES = new Set(['TenantAdmin', 'Principal', 'VicePrincipal', 'Staff'])
export const HOLD_ROLES = new Set(['TenantAdmin', 'Principal'])

/** Newest first, as the server sends them; a paper still being checked leads. */
export function shelfOrder(papers: readonly Paper[]): Paper[] {
  const rank = (p: Paper) => (p.status === 'scanning' || p.status === 'quarantined' ? 0 : 1)
  return [...papers].sort((a, b) => rank(a) - rank(b) || b.uploadedAt.localeCompare(a.uploadedAt))
}

export const isChecking = (p: Paper) => p.status === 'scanning'
export const isRefused = (p: Paper) => p.status === 'quarantined'

/** The title a paper goes by: its own name when it is an "other" paper that has one. */
export function paperName(p: Pick<Paper, 'documentType' | 'documentTitle'>, kindLabel: (k: PaperKind) => string): string {
  return p.documentType === 'other' && p.documentTitle ? p.documentTitle : kindLabel(p.documentType)
}

/** Wait between reads while a new file is being checked: about 20 seconds in practice, backing off to 60. */
export function scanPollDelay(reads: number): number {
  return Math.min(60_000, Math.round(4_000 * 1.5 ** Math.max(0, reads)))
}

/** Links are signed for two minutes; read again before they lapse. */
export const LINK_REFRESH_MS = 90_000
