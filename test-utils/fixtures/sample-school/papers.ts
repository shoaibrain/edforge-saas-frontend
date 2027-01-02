/**
 * The papers the sample school keeps about its staff, as the staff profile and Today draw them. The
 * design draws Claire Greene's and Robert Turner's whole (documents/staff-papers), and nobody else's.
 *
 * Test only: never import this from application code.
 */
import { canReadDocument, type DocumentActorRole, type DocumentTypeId, type RecordDocumentListDto, type RecordDocumentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, SAMPLE_PHOTO, relatedId, samplePersona, sessionPersona, staffNamed, userIdOf } from '.'

interface Paper { kind: DocumentTypeId; title?: string; expiresOn?: string; number?: string; added?: string; by?: string }
const LETTER: Paper = { kind: 'appointment_letter' }
const ID_COPY: Paper = { kind: 'staff_id_copy' }
const QUALIFICATION: Paper = { kind: 'qualification' }
/** As the server lists them; Claire Greene's and Robert Turner's are drawn whole (documents/staff-papers). */
const PAPERS: Record<string, Paper[]> = {
  teacher: [
    { kind: 'licence', title: 'Teaching license', expiresOn: '2027-03-23', number: 'CO-0412-7781', added: '2022-03-30', by: 'Daniel Okafor' },
    { ...LETTER, added: '2019-08-20', by: 'Margaret Whitfield' },
    { ...QUALIFICATION, title: 'Bachelor’s degree', added: '2019-08-20', by: 'Daniel Okafor' },
    { kind: 'staff_photo', added: '2026-08-18', by: 'Nathan Lawson' },
  ],
  driver: [
    { kind: 'licence', title: 'Driver’s license', expiresOn: '2027-02-23', number: '06-045-1234', added: '2023-02-27', by: 'Daniel Okafor' },
    { ...ID_COPY, title: 'Social Security card', number: '•••-••-1234', added: '2021-09-14', by: 'Daniel Okafor' },
    { ...LETTER, added: '2026-09-01', by: 'Margaret Whitfield' },
    { ...QUALIFICATION, title: 'High school diploma', added: '2021-09-14', by: 'Daniel Okafor' },
    { kind: 'staff_photo', added: '2026-06-12', by: 'Nathan Lawson' },
  ],
}

const papersOf = (staffId: string): RecordDocumentResponseDto[] => {
  const [who, papers] = Object.entries(PAPERS).find(([persona]) => samplePersona(persona).staffId === staffId) ?? ['', []]
  return papers.map((p, i) => ({
    documentId: relatedId(staffId, `e${i.toString().padStart(7, '0')}`), ownerType: 'staff', ownerId: staffId, schoolId: SAMPLE.school.id, documentType: p.kind,
    // A photo is the one kind the server takes as an image only.
    ...(p.kind === 'staff_photo' ? { fileName: `${who}-${p.kind}.jpg`, fileType: 'image/jpeg' } : { fileName: `${who}-${p.kind}.pdf`, fileType: 'application/pdf' }),
    fileSize: 48_000, ...(p.title && { documentTitle: p.title }), ...(p.expiresOn && { expiresOn: p.expiresOn }), ...(p.number && { issuerDocumentIdentificationCode: p.number }),
    status: 'ready', downloadUrl: p.kind === 'staff_photo' ? SAMPLE_PHOTO : `/api/papers/${relatedId(staffId, `e${i.toString().padStart(7, '0')}`)}`, uploadedAt: `${p.added ?? SAMPLE.year.startDate}T15:00:00.000Z`, uploadedBy: p.by ? userIdOf(staffNamed(p.by)) : samplePersona('admin').userId,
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
