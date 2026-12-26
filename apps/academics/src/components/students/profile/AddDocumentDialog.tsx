/**
 * Add one document to a student: its kind, the file, and a certificate's
 * number or another document's title. The file is announced, uploaded and
 * checked by the server; the dialog shows the progress and stays open with
 * the reason when it fails.
 */
import { useCallback, useState } from 'react'
import { Upload } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Field, Input, Modal, ModalFooter, NativeSelect } from '@edforge/ui'
import { FilePickButton, UploadList } from '../../common/UploadList'
import { studentDocumentKeys } from '../../../hooks/useStudentDocuments'
import { useUploadQueue, type QueuedUpload } from '../../../hooks/useUploadQueue'
import { uploadStudentDocument } from '../../../services/academic-files.service'
import { contentRefusal } from '../../../lib/content-refusals'
import { documentAccept, documentFileCheck } from '../../../lib/file-checks'
import { STUDENT_DOCUMENT_TYPES, type StudentDocumentType } from '../../../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

const NUMBERED: readonly StudentDocumentType[] = ['birth_certificate', 'transfer_certificate']

export function AddDocumentDialog({ studentId, schoolId, t, onClose, replaces }: { studentId: string; schoolId: string; t: Translate; onClose: () => void; replaces?: { documentId: string; documentType: string; issuerDocumentIdentificationCode?: string; documentTitle?: string } }) {
  const qc = useQueryClient()
  const [type, setType] = useState<StudentDocumentType>((replaces?.documentType as StudentDocumentType | undefined) ?? 'birth_certificate')
  // The server keeps only what is sent, so a replacement starts with the paper's number and name.
  const [number, setNumber] = useState(replaces?.issuerDocumentIdentificationCode ?? '')
  const [title, setTitle] = useState(replaces?.documentTitle ?? '')
  const describe = useCallback((err: unknown) => contentRefusal(err, t), [t])
  const queue = useUploadQueue(describe)
  const entry: QueuedUpload | undefined = queue.items[queue.items.length - 1]
  const running = entry?.status === 'running'
  const ready = entry?.status === 'waiting' || entry?.status === 'failed'

  const pick = (file: File) => {
    queue.clear()
    queue.add([file], documentFileCheck(type, t))
  }

  const changeType = (next: StudentDocumentType) => {
    setType(next)
    if (entry) {
      queue.clear()
      queue.add([entry.file], documentFileCheck(next, t))
    }
  }

  const upload = async () => {
    if (!entry || !ready) return
    const meta = {
      documentType: type,
      ...(NUMBERED.includes(type) && number.trim() && { issuerDocumentIdentificationCode: number.trim() }),
      ...(type === 'other' && title.trim() && { documentTitle: title.trim() }),
    }
    const failed = await queue.run([entry], (file, onProgress) => uploadStudentDocument(studentId, schoolId, file, meta, onProgress, replaces?.documentId))
    if (failed > 0) return
    await qc.invalidateQueries({ queryKey: studentDocumentKeys.list(studentId, schoolId) })
    toast.success(t('school.students.documents.added', { type: t(`school.students.documents.type.${type}`) }))
    onClose()
  }

  return (
    <Modal presentation="panel" open onClose={running ? () => undefined : onClose} title={t(replaces ? 'school.students.documents.replaceTitle' : 'school.students.documents.addTitle')} description={t(replaces ? 'school.students.documents.replaceBody' : 'school.students.documents.addBody')} size="md">
      <div className="flex flex-col gap-4">
        {!replaces && (
          <NativeSelect
            label={t('school.students.documents.kind')}
            value={type}
            onChange={(v) => v && changeType(v as StudentDocumentType)}
            disabled={running}
            options={STUDENT_DOCUMENT_TYPES.map((value) => ({ value, label: t(`school.students.documents.type.${value}`) }))}
          />
        )}
        {NUMBERED.includes(type) && (
          <Field label={t('school.students.documents.number')} helperText={t('school.students.documents.numberHelp')}>
            <Input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={60} disabled={running} />
          </Field>
        )}
        {type === 'other' && (
          <Field label={t('school.students.documents.title')}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} disabled={running} />
          </Field>
        )}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('school.students.documents.file')}</span>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-tertiary))] px-4 py-3">
            <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">{t(type === 'photo' ? 'school.students.documents.photoTypes' : 'school.students.documents.fileTypes')}</span>
            <FilePickButton accept={documentAccept(type)} label={t('school.students.documents.choose')} disabled={running} onPick={(files) => pick(files[0])}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {entry ? t('school.students.documents.chooseAnother') : t('school.students.documents.choose')}
            </FilePickButton>
          </div>
          <UploadList items={queue.items} label={t('school.students.documents.uploads')} t={t} waitingText={t('school.students.documents.readyToUpload')} />
        </div>
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={running}>{t('school.students.documents.cancel')}</Button>
        <Button type="button" onClick={() => void upload()} disabled={!ready || running} isLoading={running}>
          {entry?.status === 'failed' ? t('content.upload.retry') : t('school.students.documents.upload')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
