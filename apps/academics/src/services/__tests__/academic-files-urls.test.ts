/**
 * Service-URL guard for student documents, classwork files, the transfer
 * certificate on a leaver's exit and the classwork publish time: each asserts
 * the exact URL, query and body the backend serves
 * (student-documents.controller, classwork-attachments.controller,
 * enrollment.controller withdraw, classwork.controller).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({ items: [] }),
  apiPost: vi.fn().mockResolvedValue({}),
  apiPatch: vi.fn().mockResolvedValue({}),
  apiDelete: vi.fn().mockResolvedValue(undefined),
}))

import { apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api'
import { FakeXhr, fileOf } from '../../lib/__tests__/fake-xhr'
import {
  addClassworkAttachment,
  addStudentDocument,
  completeClassworkAttachment,
  completeStudentDocument,
  getClassworkAttachments,
  getStudentDocuments,
  removeClassworkAttachment,
  removeStudentDocument,
  uploadClassworkFile,
  uploadStudentDocument,
} from '../academic-files.service'
import { createClassworkItem, updateClassworkItem, withdrawStudent } from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>
const patch = apiPatch as unknown as ReturnType<typeof vi.fn>
const del = apiDelete as unknown as ReturnType<typeof vi.fn>
const SCHOOL = '11111111-1111-1111-1111-111111111111'
const STUDENT = '22222222-2222-2222-2222-222222222222'
const SECTION = '33333333-3333-3333-3333-333333333333'
const ITEM = '44444444-4444-4444-4444-444444444444'
const DOC = '55555555-5555-5555-5555-555555555555'
const FILE_ID = '66666666-6666-6666-6666-666666666666'

describe('student document URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getStudentDocuments → GET /academics/students/:id/documents?schoolId', async () => {
    await getStudentDocuments(STUDENT, SCHOOL)
    expect(get).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents`, { schoolId: SCHOOL })
  })

  it('addStudentDocument → POST …/documents?schoolId= with the announced file', async () => {
    const body = { documentType: 'birth_certificate' as const, fileName: 'birth.pdf', fileType: 'application/pdf', fileSize: 2048, issuerDocumentIdentificationCode: 'BC-77' }
    await addStudentDocument(STUDENT, SCHOOL, body)
    expect(post).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents?schoolId=${SCHOOL}`, body)
  })

  it('completeStudentDocument → POST …/documents/:documentId/complete?schoolId=', async () => {
    await completeStudentDocument(STUDENT, DOC, SCHOOL)
    expect(post).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents/${DOC}/complete?schoolId=${SCHOOL}`)
  })

  it('removeStudentDocument → DELETE …/documents/:documentId?schoolId=', async () => {
    await removeStudentDocument(STUDENT, DOC, SCHOOL)
    expect(del).toHaveBeenCalledWith(`/academics/students/${STUDENT}/documents/${DOC}?schoolId=${SCHOOL}`)
  })
})

describe('classwork file URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getClassworkAttachments → GET /academics/classwork/:itemId/attachments?schoolId&sectionId', async () => {
    await getClassworkAttachments(ITEM, SCHOOL, SECTION)
    expect(get).toHaveBeenCalledWith(`/academics/classwork/${ITEM}/attachments`, { schoolId: SCHOOL, sectionId: SECTION })
  })

  it('addClassworkAttachment → POST …/attachments?schoolId=&sectionId= { kind: file, … }', async () => {
    const body = { kind: 'file' as const, fileName: 'notes.pdf', fileType: 'application/pdf', fileSize: 10 }
    await addClassworkAttachment(ITEM, SCHOOL, SECTION, body)
    expect(post).toHaveBeenCalledWith(`/academics/classwork/${ITEM}/attachments?schoolId=${SCHOOL}&sectionId=${SECTION}`, body)
  })

  it('completeClassworkAttachment and removeClassworkAttachment carry both scopes', async () => {
    await completeClassworkAttachment(ITEM, FILE_ID, SCHOOL, SECTION)
    expect(post).toHaveBeenCalledWith(`/academics/classwork/${ITEM}/attachments/${FILE_ID}/complete?schoolId=${SCHOOL}&sectionId=${SECTION}`)
    await removeClassworkAttachment(ITEM, FILE_ID, SCHOOL, SECTION)
    expect(del).toHaveBeenCalledWith(`/academics/classwork/${ITEM}/attachments/${FILE_ID}?schoolId=${SCHOOL}&sectionId=${SECTION}`)
  })
})

describe('the full upload flows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    FakeXhr.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('uploadStudentDocument announces the picked file, PUTs it, then completes that document', async () => {
    post.mockResolvedValueOnce({ document: { documentId: DOC }, uploadUrl: 'https://storage.example/doc', uploadExpiresIn: 300 }).mockResolvedValueOnce({ documentId: DOC, status: 'ready' })
    const photo = fileOf('face.jpg', 'image/jpeg', 4096)
    await uploadStudentDocument(STUDENT, SCHOOL, photo, { documentType: 'photo' })
    expect(post).toHaveBeenNthCalledWith(1, `/academics/students/${STUDENT}/documents?schoolId=${SCHOOL}`, { documentType: 'photo', fileName: 'face.jpg', fileType: 'image/jpeg', fileSize: 4096 })
    expect(FakeXhr.sent[0]).toMatchObject({ method: 'PUT', url: 'https://storage.example/doc', headers: { 'Content-Type': 'image/jpeg' } })
    expect(post).toHaveBeenNthCalledWith(2, `/academics/students/${STUDENT}/documents/${DOC}/complete?schoolId=${SCHOOL}`)
  })

  it('uploadClassworkFile frees the item place with DELETE when storage refuses the file', async () => {
    FakeXhr.reset(403)
    post.mockResolvedValueOnce({ attachment: { attachmentId: FILE_ID }, uploadUrl: 'https://storage.example/cw', uploadExpiresIn: 300 })
    await expect(uploadClassworkFile(ITEM, SCHOOL, SECTION, fileOf('notes.pdf', 'application/pdf'))).rejects.toMatchObject({ status: 403 })
    expect(post).toHaveBeenCalledTimes(1)
    expect(del).toHaveBeenCalledWith(`/academics/classwork/${ITEM}/attachments/${FILE_ID}?schoolId=${SCHOOL}&sectionId=${SECTION}`)
  })
})

describe('transfer certificate and publish time', () => {
  beforeEach(() => vi.clearAllMocks())

  it('withdrawStudent sends the transfer certificate with the exit', async () => {
    const data = {
      withdrawalDate: '2026-11-20',
      reason: 'Moved away',
      exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated',
      transferCertificate: { transferCertificateNumber: 'TC-2083-014', issueDate: '2026-11-20' },
    }
    await withdrawStudent(SCHOOL, 'y83', STUDENT, data)
    expect(post).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/years/y83/students/${STUDENT}/withdraw`, data)
  })

  it('createClassworkItem and updateClassworkItem carry scheduledAt as sent', async () => {
    await createClassworkItem({ sectionId: SECTION, schoolId: SCHOOL, type: 'material', title: 'Notes', status: 'scheduled', scheduledAt: '2026-12-01T02:15:00.000Z' } as never)
    expect(post).toHaveBeenCalledWith('/academics/classwork', expect.objectContaining({ status: 'scheduled', scheduledAt: '2026-12-01T02:15:00.000Z' }))
    await updateClassworkItem(ITEM, SCHOOL, SECTION, { scheduledAt: null })
    expect(patch).toHaveBeenCalledWith(`/academics/classwork/${ITEM}?schoolId=${SCHOOL}&sectionId=${SECTION}`, { scheduledAt: null })
  })
})
