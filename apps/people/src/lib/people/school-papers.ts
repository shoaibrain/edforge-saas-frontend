/**
 * The school's papers (design 2.0, documents/school-papers): what runs out,
 * soonest first, from the school's copies and the teachers' licences, and how
 * the school's own papers stand on their shelf.
 */
import { canReadDocument, canUploadDocument, SCHOOL_DOCUMENT_TYPES } from '@aibrains/shared-types'
import type { CredentialResponseDto, DocumentActorRole, DocumentTypeId, ExpiringDocumentsResponseDto, RecordDocumentResponseDto } from '@aibrains/shared-types'
import { daysFrom } from './staff-profile'
import { drawnAs, WARN_DAYS } from './staff-papers'

export type SchoolPaper = RecordDocumentResponseDto
export type SchoolKind = (typeof SCHOOL_DOCUMENT_TYPES)[number]

/** The drawing's shelf order. */
const SHELF_ORDER: readonly string[] = ['school_registration', 'operating_licence', 'tax_registration', 'agreement', 'fire_safety', 'building_permit', 'affiliation', 'school_other']
const rank = (type: string) => SHELF_ORDER.indexOf(type) + 1 || SHELF_ORDER.length + 1

const SCHOOL_DRAWN: Record<string, string> = {
  school_registration: 'certificate',
  operating_licence: 'certificate',
  affiliation: 'certificate',
  fire_safety: 'certificate',
  building_permit: 'certificate',
  tax_registration: 'taxletter',
  agreement: 'contract',
  school_other: 'letter',
}
/** The outline and proportions a paper is drawn with, the school's or a staff member's. */
export const paperDrawnAs = (type: string) => SCHOOL_DRAWN[type] ?? drawnAs(type)

export const maySeeSchoolPapers = (roles: readonly DocumentActorRole[]) => SCHOOL_DOCUMENT_TYPES.some((kind) => canReadDocument(kind, roles))
export const mayAddSchool = (roles: readonly DocumentActorRole[]) => SCHOOL_DOCUMENT_TYPES.filter((kind) => canUploadDocument(kind, roles))
export const mayChangeSchool = (type: string, roles: readonly DocumentActorRole[]) =>
  (SCHOOL_DOCUMENT_TYPES as readonly string[]).includes(type) && canUploadDocument(type as DocumentTypeId, roles)

/** The kinds that can't be added without their end date, as the drawing asks for it. */
export const ENDS_NEEDED: readonly string[] = ['school_registration', 'agreement']

/** One paper that has run out or runs out within the warning. */
export interface DuePaper {
  id: string
  /** Set for a staff member's paper; a school paper has none. */
  staffId?: string
  /** The school's copy, when it keeps one; a teacher's licence may be on their record alone. */
  documentId?: string
  type: string
  title?: string
  ownerName?: string
  expiresOn: string
  /** Days it still runs; below zero once it has run out. */
  days: number
  /** Who issued a teacher's licence. */
  issuer?: string
  /** A licence known from the person's record alone: drawn as a teaching licence's page, where a copy on file is a card. */
  teaching?: true
}

const day = (date: string) => date.slice(0, 10)

interface DueSource {
  expiring: ExpiringDocumentsResponseDto['items']
  /** Every credential that runs out, across the organization. */
  credentials: readonly CredentialResponseDto[]
  /** The school's current staff. */
  staffIds: ReadonlySet<string>
  /** Papers a renewed copy has taken the place of, though still on file. */
  replaced: ReadonlySet<string>
  today: string
}

/**
 * Every dated paper known, soonest first: the school's copies and the
 * teachers' licences, one row where both name the same licence. A bus's
 * papers belong to the Buses page.
 */
export function allDated({ expiring, credentials, staffIds, replaced, today }: DueSource): DuePaper[] {
  const rows: DuePaper[] = expiring
    .filter((d) => d.ownerType !== 'vehicle' && !replaced.has(d.documentId))
    .map((d) => ({
      id: d.documentId,
      documentId: d.documentId,
      ...(d.ownerType === 'staff' && { staffId: d.ownerId, ownerName: d.ownerName }),
      type: d.documentType,
      title: d.documentTitle,
      expiresOn: day(d.expiresOn),
      days: daysFrom(today, d.expiresOn),
    }))
  for (const c of credentials) {
    if (c.credentialTypeDescriptor !== 'license' || !c.expirationDate || !staffIds.has(c.staffId)) continue
    const copy = rows.find((r) => r.staffId === c.staffId && r.type === 'licence' && r.expiresOn === day(c.expirationDate!))
    if (copy) copy.issuer = c.issuingOrganization
    else rows.push({ id: c.credentialId, staffId: c.staffId, type: 'licence', title: c.name, expiresOn: day(c.expirationDate), days: daysFrom(today, c.expirationDate), issuer: c.issuingOrganization, teaching: true })
  }
  return rows.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))
}

export const dueWithin = (rows: readonly DuePaper[]) => rows.filter((r) => r.days <= WARN_DAYS)

/** The shelf: a file still being checked or kept apart, then by kind. A file never finished sending is not a paper. */
export function schoolShelf(papers: readonly SchoolPaper[]): SchoolPaper[] {
  const place = (p: SchoolPaper) => (p.status !== 'ready' ? -1 : rank(p.documentType))
  return papers.filter((p) => p.status !== 'pending').sort((a, b) => place(a) - place(b) || (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999'))
}

/**
 * The paper on file that a new one, not through its check yet, takes the place
 * of: the one it was sent to renew, or, for a file sent from elsewhere, the
 * same paper where it is running out. Any other paper is added beside.
 */
export function givesWay(paper: SchoolPaper, all: readonly SchoolPaper[], replaced: readonly string[], today: string): SchoolPaper | undefined {
  return (
    all.find((p) => replaced.includes(p.documentId)) ??
    all.find((p) => p !== paper && p.status === 'ready' && !!p.expiresOn && daysFrom(today, p.expiresOn) <= WARN_DAYS && p.documentType === paper.documentType && (p.documentTitle ?? '') === (paper.documentTitle ?? ''))
  )
}

/** A year on from a date, which is what a renewed paper usually runs to. */
export function yearOn(date: string): string {
  const [y, m, d] = day(date).split('-').map(Number) as [number, number, number]
  // February 29 runs to February 28.
  return `${y + 1}-${String(m).padStart(2, '0')}-${String(m === 2 && d === 29 ? 28 : d).padStart(2, '0')}`
}

/** The runway shows ten days behind today and sixty ahead. */
const BEHIND = 10
const SPAN = 70
export const onRunway = (days: number) => ((Math.max(-BEHIND, Math.min(days, SPAN - BEHIND)) + BEHIND) / SPAN) * 100

/** A name as it reads inside a sentence: "the registration certificate", but "the Bus 3 contract" and "IRS letter" as written. */
export const midSentence = (name: string) => (/\d/.test(name) || !/^\p{Lu}\p{Ll}/u.test(name) ? name : name.charAt(0).toLocaleLowerCase() + name.slice(1))
