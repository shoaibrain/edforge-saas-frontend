/**
 * The papers the sample school keeps about its staff, as the staff profile and Today draw them. The
 * design names one paper for each of four people and counts the rest ("Teaching license and 3 more"),
 * so only those are drawn; the rest are the server's own kinds, to make the count.
 *
 * Test only: never import this from application code.
 */
import { canReadDocument, type DocumentActorRole, type DocumentTypeId, type RecordDocumentListDto, type RecordDocumentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, samplePersona, sessionPersona } from '.'

interface Paper { kind: DocumentTypeId; title?: string; expiresOn?: string }
const LETTER: Paper = { kind: 'appointment_letter' }
const ID_COPY: Paper = { kind: 'staff_id_copy' }
const QUALIFICATION: Paper = { kind: 'qualification' }
/** Newest first, as the server lists them. */
const PAPERS: Record<string, Paper[]> = {
  teacher: [{ kind: 'licence', title: 'Teaching license', expiresOn: '2027-03-23' }, QUALIFICATION, ID_COPY, LETTER],
  staff: [LETTER, QUALIFICATION, ID_COPY],
  nurse: [{ kind: 'licence', title: 'Nursing license' }, QUALIFICATION, LETTER],
  driver: [{ kind: 'licence', title: 'Driver’s license', expiresOn: '2027-02-23' }, QUALIFICATION, ID_COPY, LETTER, { kind: 'staff_other' }],
}
const UPLOADED = `${SAMPLE.year.startDate}T15:00:00.000Z`

const papersOf = (staffId: string): RecordDocumentResponseDto[] => {
  const [who, papers] = Object.entries(PAPERS).find(([persona]) => samplePersona(persona).staffId === staffId) ?? ['', []]
  return papers.map((p, i) => ({
    documentId: relatedId(staffId, `e${i.toString().padStart(7, '0')}`), ownerType: 'staff', ownerId: staffId, schoolId: SAMPLE.school.id, documentType: p.kind,
    fileName: `${who}-${p.kind}.pdf`, fileType: 'application/pdf', fileSize: 48_000, ...(p.title && { documentTitle: p.title }), ...(p.expiresOn && { expiresOn: p.expiresOn }),
    status: 'ready', uploadedAt: UPLOADED, uploadedBy: samplePersona('admin').userId,
  }))
}

/** What `persona` may read of a staff member's papers: a leader's kinds, or their own. Undefined when the role reads none at all. */
export function staffPapers(staffId: string, persona?: string): RecordDocumentListDto | undefined {
  if (persona === 'visitor') return undefined
  const session = persona ? sessionPersona(persona) : undefined
  const role = session && !session.isAdmin ? session.schoolRole : 'TenantAdmin'
  if (!role || role === 'Parent' || role === 'Student') return undefined
  const relation = session?.persona.staffId === staffId ? 'self' : 'none'
  return { items: papersOf(staffId).filter((d) => canReadDocument(d.documentType as DocumentTypeId, [role as DocumentActorRole], relation)) }
}
