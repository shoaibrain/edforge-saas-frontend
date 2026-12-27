import { fileProblem } from './presigned-upload'
import { fileProblemText } from './content-refusals'
import { ACADEMIC_FILE_MAX_BYTES, ATTACHMENT_CONTENT_TYPES, CLASSWORK_MAX_ATTACHMENTS, STUDENT_DOCUMENT_CONTENT_TYPES, type StudentDocumentType } from '../types/wave1'

type T = (key: string, options?: Record<string, unknown>) => string

// The server refuses WebP for a student document.
const DOCUMENT_TYPES = STUDENT_DOCUMENT_CONTENT_TYPES.filter((type) => type !== 'image/webp')
const IMAGE_TYPES = DOCUMENT_TYPES.filter((type) => type.startsWith('image/'))

/** The file types a document of this kind takes: a photo is an image; the rest also take a PDF. */
export function documentAccept(type: StudentDocumentType): readonly string[] {
  return type === 'photo' ? IMAGE_TYPES : DOCUMENT_TYPES
}

export function documentFileCheck(type: StudentDocumentType, t: T): (file: File) => string | null {
  return (file) => {
    const problem = fileProblem(file, documentAccept(type), ACADEMIC_FILE_MAX_BYTES)
    return problem ? fileProblemText(problem, t, t(type === 'photo' ? 'school.students.documents.photoTypes' : 'school.students.documents.fileTypes')) : null
  }
}

/** Checks each chosen classwork file, and refuses those past the item's room. */
export function classworkFileCheck(t: T, room: number): (file: File) => string | null {
  let left = room
  return (file) => {
    const problem = fileProblem(file, ATTACHMENT_CONTENT_TYPES, ACADEMIC_FILE_MAX_BYTES)
    if (problem) return fileProblemText(problem, t, t('content.files.allowed'))
    if (left <= 0) return t('content.refusal.full', { max: CLASSWORK_MAX_ATTACHMENTS })
    left -= 1
    return null
  }
}
