import { readApiError } from '@edforge/api-client/errors'
import { StorageUploadError, type FileProblem } from './presigned-upload'
import { ACADEMIC_FILE_MAX_BYTES, CLASSWORK_MAX_ATTACHMENTS } from '../types/wave1'

type T = (key: string, options?: Record<string, unknown>) => string

const KEY_OF_CODE: Record<string, string> = {
  STUDENT_DOCUMENTS_DISABLED: 'documentsOff',
  CLASSWORK_ATTACHMENTS_DISABLED: 'attachmentsOff',
  CLASSWORK_SCHEDULE_DISABLED: 'scheduleOff',
  TRANSFER_CERTIFICATE_DISABLED: 'certificateOff',
  STUDENT_NOT_IN_SCOPE: 'studentOutOfScope',
  SECTION_OUT_OF_SCOPE: 'sectionOutOfScope',
  DOCUMENT_NOT_UPLOADED: 'notUploaded',
  ATTACHMENT_NOT_UPLOADED: 'notUploaded',
  DOCUMENT_UPLOAD_MISMATCH: 'mismatch',
  ATTACHMENT_UPLOAD_MISMATCH: 'mismatch',
  DOCUMENT_NOT_FOUND: 'documentGone',
  ATTACHMENT_NOT_FOUND: 'attachmentGone',
  CLASSWORK_ITEM_NOT_FOUND: 'itemGone',
  DOCUMENT_CHANGED: 'changed',
  CLASSWORK_ITEM_CHANGED: 'changed',
  CLASSWORK_ATTACHMENTS_FULL: 'full',
  SECTION_CLOSED: 'sectionClosed',
  TERM_FINALIZED: 'termFinalized',
  CLASSWORK_SCHEDULE_PAST: 'schedulePast',
  CLASSWORK_SCHEDULE_REQUIRED: 'scheduleRequired',
  CLASSWORK_SCHEDULE_STATUS: 'scheduleStatus',
  TRANSFER_CERTIFICATE_NUMBER_TAKEN: 'certificateTaken',
}

/**
 * A refused document, classwork file, schedule or transfer certificate write
 * in plain words, by its code. A file storage refused says so; any other
 * coded refusal keeps the server's message.
 */
export function contentRefusal(err: unknown, t: T): string {
  if (err instanceof StorageUploadError) return t('content.refusal.storage')
  const { code, message } = readApiError(err)
  const key = code ? KEY_OF_CODE[code] : undefined
  if (key) return t(`content.refusal.${key}`, { max: CLASSWORK_MAX_ATTACHMENTS })
  return code ? message : t('content.refusal.failed')
}

/** Why a chosen file can't go up, before anything is sent. */
export function fileProblemText(problem: FileProblem, t: T, allowed: string): string {
  return t(`content.problem.${problem}`, { allowed, max: Math.round(ACADEMIC_FILE_MAX_BYTES / (1024 * 1024)) })
}
