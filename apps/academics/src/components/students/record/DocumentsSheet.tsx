/**
 * The student's documents, opened from the record's More menu: the photo,
 * birth certificate, transfer certificate and other papers, each with a
 * download link signed for ten minutes. Staff with the students edit
 * permission add and remove them while `acadStudentDocuments` is on.
 */
import { useCallback, useState } from 'react'
import { Camera, Download, FileText, FolderOpen, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAcadFlag } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, EmptyState, ErrorState, Field, GroupedList, InlineAlert, Input, ListRow, Modal, ModalFooter, Select, Skeleton, cn, focusRing } from '@edforge/ui'
import { FilePickButton, UploadList } from '../../common/UploadList'
import { studentDocumentKeys, useRemoveStudentDocument, useStudentDocuments } from '../../../hooks/useStudentDocuments'
import { useUploadQueue, type QueuedUpload } from '../../../hooks/useUploadQueue'
import { uploadStudentDocument } from '../../../services/academic-files.service'
import { contentRefusal } from '../../../lib/content-refusals'
import { documentAccept, documentFileCheck } from '../../../lib/file-checks'
import { formatFileSize } from '../../../lib/presigned-upload'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { StudentDocument, StudentDocumentType } from '../../../types/wave1'

const TYPES: readonly StudentDocumentType[] = ['birth_certificate', 'transfer_certificate', 'photo', 'other']
const NUMBERED: readonly StudentDocumentType[] = ['birth_certificate', 'transfer_certificate']
const ICON: Record<StudentDocumentType, typeof FileText> = { photo: Camera, birth_certificate: FileText, transfer_certificate: ShieldCheck, other: FolderOpen }

type View = { kind: 'list' } | { kind: 'add' } | { kind: 'remove'; doc: StudentDocument }

export function DocumentsSheet({ studentId, schoolId, canEdit, onClose }: { studentId: string; schoolId: string; canEdit: boolean; onClose: () => void }) {
  const { t } = useAcademicsI18n()
  const d = (key: string, o?: Record<string, unknown>) => t(`school.students.documents.${key}`, o)
  const writable = useAcadFlag('acadStudentDocuments') && canEdit
  const list = useStudentDocuments(studentId, schoolId)
  const remove = useRemoveStudentDocument(studentId, schoolId)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [refusal, setRefusal] = useState<string | null>(null)
  const docs = list.data?.items ?? []

  if (view.kind === 'add') {
    return <AddDocument studentId={studentId} schoolId={schoolId} onBack={() => setView({ kind: 'list' })} onClose={onClose} />
  }

  if (view.kind === 'remove') {
    const doc = view.doc
    return (
      <Modal presentation="panel" open onClose={onClose} closeDisabled={remove.isPending} title={d('removeTitle', { name: doc.fileName })} size="md">
        <p className="m-0 text-sm leading-5 text-text-secondary">{d('removeBody')}</p>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => setView({ kind: 'list' })} disabled={remove.isPending}>
            {d('keep')}
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={remove.isPending}
            onClick={() =>
              remove.mutate(doc.documentId, {
                onSuccess: () => setView({ kind: 'list' }),
                onError: (err) => {
                  setRefusal(contentRefusal(err, t))
                  setView({ kind: 'list' })
                },
              })
            }
          >
            {d('remove')}
          </Button>
        </ModalFooter>
      </Modal>
    )
  }

  const add = writable ? (
    <Button size="sm" onClick={() => { setRefusal(null); setView({ kind: 'add' }) }}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {d('add')}
    </Button>
  ) : null

  return (
    <Modal presentation="panel" open onClose={onClose} title={d('heading')} description={d('body')} size="md">
      <div className="flex flex-col gap-4">
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
        {list.isLoading ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-15 w-full rounded-xl" />
            ))}
          </div>
        ) : list.isError ? (
          <ErrorState
            size="inline"
            title={d('failedTitle')}
            description={d('failedBody')}
            action={
              <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
                {t('content.upload.retry')}
              </Button>
            }
          />
        ) : docs.length === 0 ? (
          <EmptyState size="card" icon={<FolderOpen className="h-6 w-6" aria-hidden="true" />} title={d('emptyTitle')} description={d(writable ? 'emptyBody' : 'emptyReadBody')} action={add} />
        ) : (
          <>
            <GroupedList aria-label={d('heading')}>
              {docs.map((doc) => (
                <DocumentRow key={doc.documentId} doc={doc} onRemove={writable ? () => { setRefusal(null); setView({ kind: 'remove', doc }) } : undefined} />
              ))}
            </GroupedList>
            {add && <div>{add}</div>}
          </>
        )}
      </div>
    </Modal>
  )
}

function DocumentRow({ doc, onRemove }: { doc: StudentDocument; onRemove?: () => void }) {
  const { t } = useAcademicsI18n()
  const d = (key: string, o?: Record<string, unknown>) => t(`school.students.documents.${key}`, o)
  const { format } = useSchoolDate()
  const kind = doc.documentType === 'other' && doc.documentTitle ? doc.documentTitle : d(`type.${doc.documentType}`)
  const title = doc.issuerDocumentIdentificationCode ? `${kind} · ${d('numbered', { number: doc.issuerDocumentIdentificationCode })}` : kind
  return (
    <ListRow
      icon={ICON[doc.documentType]}
      title={title}
      subtitle={`${doc.fileName} · ${formatFileSize(doc.fileSize)} · ${d('uploadedOn', { date: format(doc.uploadedAt, 'medium', { secondary: true }) })}`}
      control={
        <span className="flex flex-none items-center gap-1">
          {doc.downloadUrl && (
            <a
              href={doc.downloadUrl}
              rel="noopener"
              aria-label={d('downloadNamed', { name: doc.fileName })}
              className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-full bg-background-tertiary px-3.5 text-sm font-semibold text-text-primary no-underline', focusRing)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {d('download')}
            </a>
          )}
          {onRemove && (
            <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label={d('removeNamed', { name: doc.fileName })}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </span>
      }
    />
  )
}

function AddDocument({ studentId, schoolId, onBack, onClose }: { studentId: string; schoolId: string; onBack: () => void; onClose: () => void }) {
  const { t } = useAcademicsI18n()
  const d = (key: string, o?: Record<string, unknown>) => t(`school.students.documents.${key}`, o)
  const qc = useQueryClient()
  const [type, setType] = useState<StudentDocumentType>('birth_certificate')
  const [number, setNumber] = useState('')
  const [title, setTitle] = useState('')
  const describe = useCallback((err: unknown) => contentRefusal(err, t), [t])
  const queue = useUploadQueue(describe)
  const entry: QueuedUpload | undefined = queue.items[queue.items.length - 1]
  const running = entry?.status === 'running'
  const ready = entry?.status === 'waiting' || entry?.status === 'failed'

  const pick = (file: File | undefined) => {
    if (!file) return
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
    const failed = await queue.run([entry], (file, onProgress) => uploadStudentDocument(studentId, schoolId, file, meta, onProgress))
    if (failed > 0) return
    await qc.invalidateQueries({ queryKey: studentDocumentKeys.list(studentId, schoolId) })
    toast.success(d('added', { type: d(`type.${type}`) }))
    onBack()
  }

  return (
    <Modal presentation="panel" open onClose={onClose} closeDisabled={running} title={d('addTitle')} description={d('addBody')} size="md">
      <div className="flex flex-col gap-4">
        <Select label={d('kind')} value={type} onChange={(v) => v && changeType(v as StudentDocumentType)} disabled={running} options={TYPES.map((value) => ({ value, label: d(`type.${value}`) }))} />
        {NUMBERED.includes(type) && (
          <Field label={d('number')} helperText={d('numberHelp')}>
            <Input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={60} disabled={running} />
          </Field>
        )}
        {type === 'other' && (
          <Field label={d('title')}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} disabled={running} />
          </Field>
        )}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-text-secondary">{d('file')}</span>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-background-tertiary px-4 py-3">
            <span className="min-w-0 flex-1 text-sm text-text-secondary">{d(type === 'photo' ? 'photoTypes' : 'fileTypes')}</span>
            <FilePickButton accept={documentAccept(type)} label={d('choose')} disabled={running} onPick={(files) => pick(files[0])}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {entry ? d('chooseAnother') : d('choose')}
            </FilePickButton>
          </div>
          <UploadList items={queue.items} label={d('uploads')} t={t} waitingText={d('readyToUpload')} />
        </div>
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onBack} disabled={running}>
          {d('cancel')}
        </Button>
        <Button type="button" onClick={() => void upload()} disabled={!ready || running} isLoading={running}>
          {entry?.status === 'failed' ? t('content.upload.retry') : d('upload')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
