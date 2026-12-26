/**
 * A student's papers at this school, standing on a shelf; the one chosen is
 * looked at beside it (in a sheet on a phone). Files are private and opened
 * through short signed links. The list is always the server's; adding,
 * replacing, holding and removing wait for `acadStudentDocuments`.
 */
import { useContext, useState } from 'react'
import { Download, ExternalLink, Lock, RefreshCw, Trash2, Upload } from 'lucide-react'
import { ABACContext, useAcadFlag } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, ConfirmSheet, ErrorState, Field, InlineAlert, Modal, ModalFooter, Preview, Shelf, SkeletonRows, Textarea, Tile, cn, useMediaQuery, type DocStatus, type Face } from '@edforge/ui'
import { useHoldStudentDocument, useRemoveStudentDocument, useRestoreStudentDocument, useStudentDocuments } from '../../../hooks/useStudentDocuments'
import { useAcademicsI18n } from '../../../lib/i18n'
import { contentRefusal } from '../../../lib/content-refusals'
import { formatFileSize } from '../../../lib/presigned-upload'
import type { StudentDocumentResponseDto as Paper } from '@aibrains/shared-types'
import { AddDocumentDialog } from './AddDocumentDialog'

export interface DocumentsTabProps {
  studentId: string
  schoolId?: string
  canEdit: boolean
}

type Translate = (key: string, values?: Record<string, unknown>) => string

/** The outline each kind of paper is drawn as. */
const KIND: Record<string, string> = {
  photo: 'photo',
  birth_certificate: 'birth',
  transfer_certificate: 'records',
  admission_form: 'form',
  medical: 'letter',
  guardian_id: 'idcard',
}
const REASON_MAX = 500

const kindName = (doc: Paper, t: Translate) =>
  doc.documentType === 'other' && doc.documentTitle ? doc.documentTitle : t(`school.students.documents.type.${doc.documentType}`)

function faceOf(doc: Paper): Face {
  if (doc.status === 'scanning' || doc.status === 'pending') return { is: 'waiting' }
  if (doc.status === 'quarantined') return { is: 'private' }
  return { is: 'ready', pages: doc.fileType.startsWith('image/') && doc.downloadUrl ? [{ small: doc.downloadUrl }] : [] }
}

function statusOf(doc: Paper, t: Translate): DocStatus | undefined {
  if (doc.status === 'scanning' || doc.status === 'pending') return { text: t('school.students.documents.checking') }
  if (doc.status === 'quarantined') return { text: t('school.students.documents.quarantined'), tone: 'danger' }
  return doc.legalHold ? { text: t('school.students.documents.onHold'), tone: 'warning' } : undefined
}

export function DocumentsTab({ studentId, schoolId = '', canEdit }: DocumentsTabProps) {
  const { t } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const writable = useAcadFlag('acadStudentDocuments') && canEdit && !!schoolId
  const user = useContext(ABACContext)?.user
  // The server keeps a legal hold to the principal and the organization admin.
  const holds = writable && (user?.globalRole === 'TenantAdmin' || user?.assignments?.[schoolId] === 'Principal')
  const wide = useMediaQuery('(min-width: 1024px)')
  const list = useStudentDocuments(studentId, schoolId)
  const remove = useRemoveStudentDocument(studentId, schoolId)
  const restore = useRestoreStudentDocument(studentId, schoolId)
  const hold = useHoldStudentDocument(studentId, schoolId)
  const [chosen, setChosen] = useState<string | null>(null)
  const [adding, setAdding] = useState<'new' | Paper | null>(null)
  const [removing, setRemoving] = useState<Paper | null>(null)
  const [holding, setHolding] = useState<Paper | null>(null)
  const [removed, setRemoved] = useState<Paper[]>([])
  const [refusal, setRefusal] = useState<string | null>(null)
  const docs = (list.data?.items ?? []) as Paper[]
  const open = docs.find((d) => d.documentId === chosen) ?? (wide ? docs[0] : undefined)
  const line = (d: Paper) => format(d.uploadedAt, 'medium', { secondary: true })
  const refused = (err: unknown) => setRefusal(contentRefusal(err, t))
  const release = (d: Paper) => {
    setRefusal(null)
    hold.mutate({ documentId: d.documentId, legalHold: false }, { onError: refused })
  }

  const add = writable ? (
    <Button size="sm" onClick={() => setAdding('new')}>
      <Upload className="h-4 w-4" aria-hidden="true" />{t('school.students.documents.add')}
    </Button>
  ) : null

  const look = open ? (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center">
        <Preview kind={KIND[open.documentType] ?? 'letter'} face={faceOf(open)} size={{ h: 240 }} />
      </div>
      <div>
        <p className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{kindName(open, t)}</p>
        <p className="m-0 break-words text-sm text-[rgb(var(--text-secondary))]">
          {[
            open.issuerDocumentIdentificationCode && t('school.students.documents.numbered', { number: open.issuerDocumentIdentificationCode }),
            open.fileName,
            formatFileSize(open.fileSize),
            t('school.students.documents.uploadedOn', { date: line(open) }),
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
      {open.status === 'quarantined' && <InlineAlert variant="danger">{t('school.students.documents.quarantinedBody')}</InlineAlert>}
      {open.legalHold && <InlineAlert variant="warning">{t('school.students.documents.holdBody')}</InlineAlert>}
      {open.downloadUrl && (
        <div className="grid grid-cols-2 gap-2">
          <LinkButton href={open.downloadUrl} newTab label={t('school.students.documents.openNamed', { name: open.fileName })}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />{t('school.students.documents.open')}
          </LinkButton>
          <LinkButton href={open.downloadUrl} label={t('school.students.documents.downloadNamed', { name: open.fileName })}>
            <Download className="h-4 w-4" aria-hidden="true" />{t('school.students.documents.download')}
          </LinkButton>
        </div>
      )}
      {writable && (
        <div className="flex flex-col items-start gap-1">
          {!open.legalHold && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(open)}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />{t('school.students.documents.replace')}
            </Button>
          )}
          {holds && (
            <Button type="button" variant="ghost" size="sm" disabled={hold.isPending} onClick={() => (open.legalHold ? release(open) : setHolding(open))}>
              <Lock className="h-4 w-4" aria-hidden="true" />{t(open.legalHold ? 'school.students.documents.release' : 'school.students.documents.hold')}
            </Button>
          )}
          {!open.legalHold && (
            <Button type="button" variant="ghost" size="sm" onClick={() => { setRefusal(null); setRemoving(open) }} aria-label={t('school.students.documents.removeNamed', { name: open.fileName })}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />{t('school.students.documents.remove')}
            </Button>
          )}
        </div>
      )}
    </div>
  ) : null

  return (
    <section aria-labelledby="student-docs-h" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="student-docs-h" className={cn('m-0 min-w-0 flex-1 text-base font-semibold text-[rgb(var(--text-primary))]', !docs.length && 'sr-only')}>
          {docs.length ? t('school.students.documents.onFile', { count: docs.length }) : t('school.students.documents.heading')}
        </h2>
        {docs.length > 0 && add}
      </div>
      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}

      {list.isLoading ? (
        <SkeletonRows rows={3} />
      ) : list.isError ? (
        <ErrorState
          size="inline"
          title={t('school.students.documents.failedTitle')}
          description={t('school.students.documents.failedBody')}
          action={<Button variant="outline" size="sm" onClick={() => void list.refetch()}>{t('content.upload.retry')}</Button>}
        />
      ) : docs.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {t(writable ? 'school.students.documents.emptyBody' : 'school.students.documents.emptyReadBody')}
          </p>
          {add}
        </div>
      ) : (
        <div className={cn('grid items-start gap-6', wide && 'grid-cols-[minmax(0,1fr)_18rem]')}>
          <Shelf label={t('school.students.documents.heading')}>
            {docs.map((d) => (
              <Tile
                key={d.documentId}
                kind={KIND[d.documentType] ?? 'letter'}
                face={faceOf(d)}
                size={{ h: 176 }}
                name={kindName(d, t)}
                line={line(d)}
                status={statusOf(d, t)}
                current={open?.documentId === d.documentId}
                onOpen={() => setChosen(d.documentId)}
              />
            ))}
          </Shelf>
          {wide ? <div className="rounded-xl bg-[rgb(var(--background-secondary))] p-4">{look}</div> : null}
        </div>
      )}

      {removed.length > 0 && (
        <ul aria-label={t('school.students.documents.removedHeading')} className="m-0 list-none rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-1">
          {removed.map((d) => (
            <li key={d.documentId} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-primary))]">{t('school.students.documents.removed', { name: kindName(d, t) })}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={restore.isPending}
                onClick={() => {
                  setRefusal(null)
                  restore.mutate(d.documentId, { onSuccess: () => setRemoved((all) => all.filter((x) => x.documentId !== d.documentId)), onError: refused })
                }}
              >
                {t('school.students.documents.restore')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {!wide && open && !adding && !removing && !holding && (
        <Modal presentation="panel" open onClose={() => setChosen(null)} title={kindName(open, t)} size="md">
          {look}
        </Modal>
      )}
      {adding && schoolId && (
        <AddDocumentDialog studentId={studentId} schoolId={schoolId} t={t} replaces={adding === 'new' ? undefined : adding} onClose={() => { setAdding(null); setChosen(null) }} />
      )}
      {holding && (
        <HoldDialog
          t={t}
          busy={hold.isPending}
          onClose={() => setHolding(null)}
          onHold={(reason) => {
            setRefusal(null)
            hold.mutate({ documentId: holding.documentId, legalHold: true, reason }, { onSuccess: () => setHolding(null), onError: (e) => { setHolding(null); refused(e) } })
          }}
        />
      )}
      <ConfirmSheet
        open={!!removing}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.documentId, {
            onSuccess: () => {
              setRemoved((all) => [...all, removing])
              setRemoving(null)
              setChosen(null)
            },
            onError: (err) => {
              setRemoving(null)
              refused(err)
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

function LinkButton({ href, label, newTab, children }: { href: string; label: string; newTab?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      rel="noopener noreferrer"
      target={newTab ? '_blank' : undefined}
      aria-label={label}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[rgb(var(--background-tertiary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
    >
      {children}
    </a>
  )
}

function HoldDialog({ t, busy, onClose, onHold }: { t: Translate; busy: boolean; onClose: () => void; onHold: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  return (
    <Modal presentation="panel" open onClose={onClose} title={t('school.students.documents.holdTitle')} description={t('school.students.documents.holdBody')} size="md">
      <Field label={t('school.students.documents.holdReason')} required>
        <Textarea value={reason} rows={3} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose}>{t('school.students.documents.cancel')}</Button>
        <Button type="button" disabled={!reason.trim() || busy} onClick={() => onHold(reason.trim())}>{t('school.students.documents.hold')}</Button>
      </ModalFooter>
    </Modal>
  )
}
