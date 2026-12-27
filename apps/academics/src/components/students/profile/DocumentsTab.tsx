/**
 * DocumentsTab — the student's documents at this school: photo, birth
 * certificate, transfer certificate and others, stored privately and
 * downloaded through a link signed for ten minutes. The list is always the
 * server's; adding and removing wait for `acadStudentDocuments`.
 */
import { useState } from 'react'
import { Camera, Download, FileText, FolderOpen, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, EmptyState, ErrorState, InlineAlert, cn, ConfirmSheet, SkeletonRows } from '@edforge/ui'
import { useRemoveStudentDocument, useStudentDocuments } from '../../../hooks/useStudentDocuments'
import { useAcademicsI18n } from '../../../lib/i18n'
import { contentRefusal } from '../../../lib/content-refusals'
import { formatFileSize } from '../../../lib/presigned-upload'
import type { StudentDocumentResponseDto } from '@aibrains/shared-types'
import type { StudentDocument } from '../../../types/wave1'
import { AddDocumentDialog } from './AddDocumentDialog'

export interface DocumentsTabProps {
  studentId: string
  schoolId?: string
  canEdit: boolean
  /** A parent or the student: the words about who may open the papers are for them. */
  family?: boolean
}

/** The server has more kinds and states than the local type names. */
type ServerDocument = Omit<StudentDocument, 'documentType' | 'status'> & Pick<StudentDocumentResponseDto, 'documentType' | 'status'>

const ICON: Record<ServerDocument['documentType'], typeof FileText> = { photo: Camera, birth_certificate: FileText, transfer_certificate: ShieldCheck, guardian_id: FileText, admission_form: FileText, medical: FileText, counselor_note: FileText, other: FolderOpen }
const PLAIN = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'
const TONE: Record<ServerDocument['documentType'], string> = {
  guardian_id: PLAIN,
  admission_form: PLAIN,
  medical: PLAIN,
  counselor_note: PLAIN,
  photo: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  birth_certificate: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  transfer_certificate: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  other: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function DocumentsTab({ studentId, schoolId = '', canEdit, family }: DocumentsTabProps) {
  const { t } = useAcademicsI18n()
  const writable = useAcadFlag('acadStudentDocuments') && canEdit && !!schoolId
  const list = useStudentDocuments(studentId, schoolId)
  const remove = useRemoveStudentDocument(studentId, schoolId)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<StudentDocument | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const docs = list.data?.items ?? []
  const add = writable ? (
    <Button size="sm" onClick={() => setAdding(true)}>
      <Plus className="h-4 w-4" aria-hidden="true" />{t('school.students.documents.add')}
    </Button>
  ) : null

  return (
    <section aria-labelledby="student-docs-h" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 id="student-docs-h" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.documents.heading')}</h3>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{t(family ? 'school.students.documents.familyBody' : 'school.students.documents.body')}</p>
        </div>
        {docs.length > 0 && add}
      </div>

      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}

      {list.isLoading ? (
        <SkeletonRows rows={2} />
      ) : list.isError ? (
        <ErrorState
          size="inline"
          title={t('school.students.documents.failedTitle')}
          description={t('school.students.documents.failedBody')}
          action={<Button variant="outline" size="sm" onClick={() => void list.refetch()}>{t('content.upload.retry')}</Button>}
        />
      ) : docs.length === 0 ? (
        <EmptyState
          size="card"
          icon={<FolderOpen className="h-6 w-6" aria-hidden="true" />}
          title={t('school.students.documents.emptyTitle')}
          description={t(writable ? 'school.students.documents.emptyBody' : family ? 'school.students.documents.familyEmptyBody' : 'school.students.documents.emptyReadBody')}
          action={add}
        />
      ) : (
        <ul aria-label={t('school.students.documents.heading')} className="flex flex-col gap-2">
          {docs.map((d) => (
            <DocumentRow key={d.documentId} doc={d} t={t} onRemove={writable ? () => { setRefusal(null); setRemoving(d) } : undefined} />
          ))}
        </ul>
      )}

      {adding && schoolId && <AddDocumentDialog studentId={studentId} schoolId={schoolId} t={t} onClose={() => setAdding(false)} />}
      <ConfirmSheet
        open={!!removing}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.documentId, {
            onSuccess: () => setRemoving(null),
            onError: (err) => {
              setRemoving(null)
              setRefusal(contentRefusal(err, t))
            },
          })
        }}
        title={t('school.students.documents.removeTitle', { name: removing?.fileName ?? '' })}
        body={t('school.students.documents.removeBody')}
        confirmLabel={t('school.students.documents.remove')}
        cancelLabel={t('school.students.documents.keep')}
        tone="danger"
        busy={remove.isPending}
      />
    </section>
  )
}

function DocumentRow({ doc, t, onRemove }: { doc: ServerDocument; t: (key: string, values?: Record<string, unknown>) => string; onRemove?: () => void }) {
  const { format } = useSchoolDate()
  const Icon = ICON[doc.documentType]
  const kind = doc.documentType === 'other' && doc.documentTitle ? doc.documentTitle : t(`school.students.documents.type.${doc.documentType}`)
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3 text-sm">
      <span className={cn('grid h-10 w-10 flex-none place-items-center rounded-xl', TONE[doc.documentType])} aria-hidden="true"><Icon className="h-5 w-5" /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-semibold text-[rgb(var(--text-primary))]">
          {kind}
          {doc.issuerDocumentIdentificationCode && <span className="font-normal text-[rgb(var(--text-secondary))]"> · {t('school.students.documents.numbered', { number: doc.issuerDocumentIdentificationCode })}</span>}
        </b>
        <span className="truncate text-xs text-[rgb(var(--text-secondary))]">
          {doc.fileName} · {formatFileSize(doc.fileSize)} · {t('school.students.documents.uploadedOn', { date: format(doc.uploadedAt, 'medium', { secondary: true }) })}
        </span>
        {(doc.status === 'scanning' || doc.status === 'quarantined') && (
          <span className={cn('text-xs font-semibold', doc.status === 'quarantined' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
            {t(`school.students.documents.status.${doc.status}`)}
          </span>
        )}
      </span>
      {doc.downloadUrl && (
        <a
          href={doc.downloadUrl}
          rel="noopener"
          aria-label={t('school.students.documents.downloadNamed', { name: doc.fileName })}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[rgb(var(--border-primary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />{t('school.students.documents.download')}
        </a>
      )}
      {onRemove && (
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label={t('school.students.documents.removeNamed', { name: doc.fileName })}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}
