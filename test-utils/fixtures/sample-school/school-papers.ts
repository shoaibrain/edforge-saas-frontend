/**
 * The sample school's own papers, as the School papers screen draws them
 * (documents/school-papers), the dated papers about to run out and the
 * teaching licences the organization's records hold.
 *
 * Test only: never import this from application code.
 */
import { canReadDocument, type CredentialResponseDto, type DocumentActorRole, type DocumentTypeId, type ExpiringDocumentsResponseDto, type RecordDocumentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, credentialDtos, relatedId, sessionPersona, staffNamed, userIdOf } from '.'
import { staffPapers } from './papers'
import { SAMPLE_BUSES, vehiclePapers } from './transport'

interface Paper { kind: DocumentTypeId; title: string; expiresOn?: string; number?: string; added: string; by: string }

const PAPERS: Paper[] = [
  { kind: 'school_registration', title: 'Registration certificate', expiresOn: '2027-03-11', number: 'CO-2041-0318', added: '2026-03-13', by: 'Daniel Okafor' },
  { kind: 'tax_registration', title: 'Tax exemption letter', number: '00-1456789', added: '2022-09-22', by: 'Daniel Okafor' },
  { kind: 'agreement', title: 'Bus 3 contract', expiresOn: '2027-02-04', added: '2026-02-05', by: 'Margaret Whitfield' },
  { kind: 'fire_safety', title: 'Fire safety certificate', added: '2026-08-27', by: 'Nathan Lawson' },
  { kind: 'affiliation', title: 'Association membership', added: '2026-06-12', by: 'Nathan Lawson' },
]
/** Who the licences say issued them, as the screen draws them. */
const ISSUERS: Record<string, string> = { 'Claire Greene': 'Colorado Department of Education' }

const DAY_MS = 86_400_000
const daysUntil = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${SAMPLE.now.date}T00:00:00Z`)) / DAY_MS)

/** The role a persona holds, as the server resolves it. */
export function paperRole(persona?: string): DocumentActorRole | undefined {
  if (persona === 'visitor') return undefined
  const session = persona ? sessionPersona(persona) : undefined
  return (session && !session.isAdmin ? session.schoolRole : 'TenantAdmin') as DocumentActorRole | undefined
}

export function schoolPapers(persona?: string): RecordDocumentResponseDto[] {
  const role = paperRole(persona)
  return PAPERS.map((p, i): RecordDocumentResponseDto => {
    const documentId = relatedId(SAMPLE.school.id, `f${i.toString().padStart(7, '0')}`)
    return {
      documentId, ownerType: 'school', ownerId: SAMPLE.school.id, schoolId: SAMPLE.school.id, documentType: p.kind,
      fileName: `${p.kind}.pdf`, fileType: 'application/pdf', fileSize: 48_000, documentTitle: p.title, ...(p.expiresOn && { expiresOn: p.expiresOn }), ...(p.number && { issuerDocumentIdentificationCode: p.number }),
      status: 'ready', downloadUrl: `/api/papers/${documentId}`, uploadedAt: `${p.added}T15:00:00.000Z`, uploadedBy: userIdOf(staffNamed(p.by)),
    }
  }).filter((d) => !!role && canReadDocument(d.documentType as DocumentTypeId, [role]))
}

/** Every paper past its date or reaching it within `withinDays`, the school's, the staff's and the buses', soonest first. */
export function expiringPapers(withinDays: number, persona?: string, own: readonly RecordDocumentResponseDto[] = schoolPapers(persona)): ExpiringDocumentsResponseDto {
  const staff = SAMPLE.staff.flatMap((p) => (staffPapers(p.id, persona)?.items ?? []).map((d) => ({ d, ownerName: `${p.firstName} ${p.lastName}` })))
  const buses = SAMPLE_BUSES.flatMap((bus) => vehiclePapers(bus.vehicleId).map((d) => ({ d, ownerName: bus.label })))
  const items = [...own.map((d) => ({ d, ownerName: SAMPLE.school.name })), ...staff, ...buses]
    .filter(({ d }) => d.status === 'ready' && !!d.expiresOn && daysUntil(d.expiresOn) <= withinDays)
    .map(({ d, ownerName }) => {
      const left = daysUntil(d.expiresOn!)
      return {
        documentId: d.documentId, ownerType: d.ownerType, ownerId: d.ownerId, documentType: d.documentType, ...(d.documentTitle && { documentTitle: d.documentTitle }), expiresOn: d.expiresOn!,
        expired: left < 0, ownerName, warnStage: left < 0 ? ('expired' as const) : left <= 30 ? ('30' as const) : left <= 60 ? ('60' as const) : ('later' as const),
      }
    })
    .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))
  return { schoolId: SAMPLE.school.id, through: new Date(Date.parse(`${SAMPLE.now.date}T00:00:00Z`) + withinDays * DAY_MS).toISOString().slice(0, 10), items }
}

export function expiringCredentials(days: number): CredentialResponseDto[] {
  return SAMPLE.staff.flatMap((p) =>
    credentialDtos(p)
      .filter((c) => c.expirationDate && c.daysUntilExpiration! >= 0 && c.daysUntilExpiration! <= days)
      .map((c) => ({ ...c, issuingOrganization: ISSUERS[`${p.firstName} ${p.lastName}`] ?? c.issuingOrganization })),
  )
}
