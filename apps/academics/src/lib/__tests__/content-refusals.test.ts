import { describe, expect, it } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { contentRefusal, fileProblemText } from '../content-refusals'
import { StorageUploadError } from '../presigned-upload'

const t = (key: string, values?: Record<string, unknown>) => `${key}${values && 'max' in values ? `:${values.max}` : ''}`
const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: 'now', path: '/x', ...data } } as AxiosResponse)

describe('contentRefusal', () => {
  it.each([
    ['STUDENT_DOCUMENTS_DISABLED', 'acadStudentDocuments', 'content.refusal.documentsOff'],
    ['CLASSWORK_ATTACHMENTS_DISABLED', 'acadClassworkAttachments', 'content.refusal.attachmentsOff'],
    ['CLASSWORK_SCHEDULE_DISABLED', 'acadClassworkSchedule', 'content.refusal.scheduleOff'],
    ['TRANSFER_CERTIFICATE_DISABLED', 'acadTransferCertificate', 'content.refusal.certificateOff'],
  ])('says %s plainly (409, meta.flag %s)', (code, flag, key) => {
    expect(contentRefusal(envelope(409, { code, message: 'not turned on', meta: { flag } }), t)).toBe(`${key}:10`)
  })

  it.each([
    ['DOCUMENT_NOT_UPLOADED', 409, 'notUploaded'],
    ['ATTACHMENT_UPLOAD_MISMATCH', 409, 'mismatch'],
    ['CLASSWORK_ATTACHMENTS_FULL', 409, 'full'],
    ['STUDENT_NOT_IN_SCOPE', 403, 'studentOutOfScope'],
    ['SECTION_CLOSED', 409, 'sectionClosed'],
    ['CLASSWORK_SCHEDULE_PAST', 400, 'schedulePast'],
    ['TRANSFER_CERTIFICATE_NUMBER_TAKEN', 409, 'certificateTaken'],
  ])('maps %s', (code, status, key) => {
    expect(contentRefusal(envelope(status, { code, message: 'server words', meta: {} }), t)).toBe(`content.refusal.${key}:10`)
  })

  it('keeps the server message for another coded refusal, and a plain failure otherwise', () => {
    expect(contentRefusal(envelope(400, { code: 'UNKNOWN_FIELDS', message: 'Unknown field: x' }), t)).toBe('Unknown field: x')
    expect(contentRefusal(new Error('Network Error'), t)).toBe('content.refusal.failed')
  })

  it('says storage refused the bytes', () => {
    expect(contentRefusal(new StorageUploadError(403), t)).toBe('content.refusal.storage')
  })

  it('names the size limit for an oversized file', () => {
    expect(fileProblemText('size', t, 'PDF')).toBe('content.problem.size:20')
  })
})
