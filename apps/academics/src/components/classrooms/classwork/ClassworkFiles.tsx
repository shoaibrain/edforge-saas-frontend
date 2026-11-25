/**
 * A classwork item's files and links. The list is the server's (download
 * links signed for ten minutes); adding and removing files waits for
 * `acadClassworkAttachments`. A file goes up as soon as it is chosen on a
 * saved item; on a new item it waits for the save (DraftClassworkFiles).
 */
import { useCallback, useId, useState } from 'react'
import { Download, ExternalLink, FileText, Link2, Paperclip, Trash2 } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { Button, InlineAlert } from '@edforge/ui'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'
import { FilePickButton, UploadList } from '../../common/UploadList'
import { useClassworkAttachments, useRefreshClassworkFiles, useRemoveClassworkAttachment } from '../../../hooks/useClassworkAttachments'
import { useUploadQueue, type QueuedUpload, type UploadOne } from '../../../hooks/useUploadQueue'
import { uploadClassworkFile } from '../../../services/academic-files.service'
import { contentRefusal } from '../../../lib/content-refusals'
import { classworkFileCheck } from '../../../lib/file-checks'
import { formatFileSize } from '../../../lib/presigned-upload'
import { ATTACHMENT_CONTENT_TYPES, CLASSWORK_MAX_ATTACHMENTS, type ClassworkAttachment } from '../../../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

const pendingCount = (items: readonly QueuedUpload[]) => items.filter((i) => i.status === 'waiting' || i.status === 'running').length

export function ClassworkFiles({ itemId, schoolId, sectionId, canEdit, t }: { itemId: string; schoolId: string; sectionId: string; canEdit: boolean; t: Translate }) {
  const writable = useAcadFlag('acadClassworkAttachments') && canEdit
  const headingId = useId()
  const list = useClassworkAttachments(itemId, schoolId, sectionId)
  const remove = useRemoveClassworkAttachment(itemId, schoolId, sectionId)
  const refresh = useRefreshClassworkFiles(itemId)
  const describe = useCallback((err: unknown) => contentRefusal(err, t), [t])
  const queue = useUploadQueue(describe)
  const [removing, setRemoving] = useState<ClassworkAttachment | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  const files = list.data?.items ?? []
  const uploads = queue.items.filter((i) => i.status !== 'done')
  const room = CLASSWORK_MAX_ATTACHMENTS - files.length - pendingCount(queue.items)
  const upload: UploadOne = (file, onProgress) => uploadClassworkFile(itemId, schoolId, sectionId, file, onProgress)
  const send = async (targets: readonly QueuedUpload[]) => {
    await queue.run(targets, upload)
    await refresh()
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span id={headingId} className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('content.files.heading')}</span>
        <span className="flex-1" />
        {writable && (
          <FilePickButton accept={ATTACHMENT_CONTENT_TYPES} multiple label={t('content.files.choose')} disabled={room <= 0} onPick={(picked) => void send(queue.add(picked, classworkFileCheck(t, room)))}>
            <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />{t('content.files.add')}
          </FilePickButton>
        )}
      </div>
      {list.isLoading ? (
        <span className="block h-10 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : list.isError ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('content.files.failedToLoad')}
          <Button variant="outline" size="sm" onClick={() => void list.refetch()}>{t('content.upload.retry')}</Button>
        </p>
      ) : files.length === 0 && uploads.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('content.files.none')}</p>
      ) : (
        files.length > 0 && (
          <ul aria-label={t('content.files.heading')} className="flex flex-col gap-1.5">
            {files.map((a) => (
              <AttachmentRow key={a.attachmentId} attachment={a} t={t} onRemove={writable ? () => { setRefusal(null); setRemoving(a) } : undefined} />
            ))}
          </ul>
        )
      )}
      <UploadList items={uploads} label={t('content.files.uploads')} t={t} onRetry={(i) => void send([i])} onRemove={(i) => queue.remove(i.id)} />
      {writable && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('content.files.limits', { max: CLASSWORK_MAX_ATTACHMENTS, size: 20 })}</p>}
      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      <ConfirmationDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.attachmentId, {
            onSuccess: () => setRemoving(null),
            onError: (err) => {
              setRemoving(null)
              setRefusal(contentRefusal(err, t))
            },
          })
        }}
        title={t('content.files.removeTitle', { name: removing?.fileName ?? '' })}
        description={t('content.files.removeBody')}
        confirmText={t('content.files.remove')}
        cancelText={t('content.files.keep')}
        variant="destructive"
        isLoading={remove.isPending}
      />
    </section>
  )
}

/** A new item's files: chosen now, uploaded by the editor once the item is saved. */
export function DraftClassworkFiles({ queue, disabled, t }: { queue: ReturnType<typeof useUploadQueue>; disabled?: boolean; t: Translate }) {
  const headingId = useId()
  const room = CLASSWORK_MAX_ATTACHMENTS - pendingCount(queue.items)
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span id={headingId} className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('content.files.heading')}</span>
        <span className="flex-1" />
        <FilePickButton accept={ATTACHMENT_CONTENT_TYPES} multiple label={t('content.files.choose')} disabled={disabled || room <= 0} onPick={(picked) => queue.add(picked, classworkFileCheck(t, room))}>
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />{t('content.files.add')}
        </FilePickButton>
      </div>
      <UploadList items={queue.items} label={t('content.files.uploads')} t={t} waitingText={t('content.files.onSave')} onRemove={disabled ? undefined : (i) => queue.remove(i.id)} />
      <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('content.files.limits', { max: CLASSWORK_MAX_ATTACHMENTS, size: 20 })}</p>
    </section>
  )
}

function AttachmentRow({ attachment: a, t, onRemove }: { attachment: ClassworkAttachment; t: Translate; onRemove?: () => void }) {
  const link = a.kind === 'link'
  const href = link ? a.fileUrl : a.downloadUrl
  return (
    <li className="flex items-center gap-2.5 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm">
      <span className="flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true">{link ? <Link2 className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{a.fileName}</b>
        <span className="text-xs text-[rgb(var(--text-secondary))]">{link ? t('content.files.link') : typeof a.fileSize === 'number' ? formatFileSize(a.fileSize) : t('content.files.file')}</span>
      </span>
      {href && (
        <a
          href={href}
          {...(link ? { target: '_blank', rel: 'noopener noreferrer' } : { rel: 'noopener' })}
          aria-label={t(link ? 'content.files.openLink' : 'content.files.download', { name: a.fileName })}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          {link ? <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
          {t(link ? 'content.files.open' : 'content.files.get')}
        </a>
      )}
      {onRemove && (
        <Button type="button" size="sm" variant="ghost" onClick={onRemove} aria-label={t('content.files.removeNamed', { name: a.fileName })}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}
