/**
 * The file picker and the list of files going up, shared by student
 * documents and classwork files: each row shows its stage and progress, and
 * a failed or refused file says why, with Try again and Remove.
 */
import { useRef, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, FileText, Loader2, X } from 'lucide-react'
import { Button, cn, type ButtonProps } from '@edforge/ui'
import { formatFileSize } from '../../lib/presigned-upload'
import type { QueuedUpload } from '../../hooks/useUploadQueue'

type Translate = (key: string, values?: Record<string, unknown>) => string

export function FilePickButton({
  accept,
  multiple,
  onPick,
  label,
  disabled,
  variant = 'outline',
  size = 'sm',
  children,
}: {
  accept: readonly string[]
  multiple?: boolean
  onPick: (files: File[]) => void
  /** The input's accessible name. */
  label: string
  disabled?: boolean
  variant?: ButtonProps['variant']
  size?: ButtonProps['size']
  children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept.join(',')}
        multiple={multiple}
        aria-label={label}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length > 0) onPick(files)
        }}
      />
      <Button type="button" variant={variant} size={size} disabled={disabled} onClick={() => input.current?.click()}>
        {children}
      </Button>
    </>
  )
}

export function UploadList({
  items,
  label,
  t,
  waitingText,
  onRetry,
  onRemove,
}: {
  items: readonly QueuedUpload[]
  label: string
  t: Translate
  /** What a waiting file is waiting for. */
  waitingText?: string
  onRetry?: (item: QueuedUpload) => void
  onRemove?: (item: QueuedUpload) => void
}) {
  if (items.length === 0) return null
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {items.map((item) => (
        <UploadRow key={item.id} item={item} t={t} waitingText={waitingText} onRetry={onRetry} onRemove={onRemove} />
      ))}
    </ul>
  )
}

function UploadRow({ item, t, waitingText, onRetry, onRemove }: { item: QueuedUpload; t: Translate; waitingText?: string; onRetry?: (item: QueuedUpload) => void; onRemove?: (item: QueuedUpload) => void }) {
  const name = item.file.name
  const percent = item.progress?.percent ?? 0
  const status =
    item.status === 'running'
      ? item.progress?.stage === 'uploading'
        ? t('content.upload.uploading', { percent })
        : item.progress?.stage === 'confirming'
          ? t('content.upload.confirming')
          : t('content.upload.preparing')
      : item.status === 'waiting'
        ? waitingText ?? t('content.upload.waiting')
        : t(`content.upload.${item.status}`)
  const bad = item.status === 'failed' || item.status === 'rejected'
  return (
    <li className={cn('flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-sm', bad ? 'border-[rgb(var(--state-danger-border)/0.5)] bg-[rgb(var(--state-danger-bg)/0.35)]' : 'border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))]')}>
      <div className="flex items-center gap-2.5">
        <span className={cn('flex-none', bad ? 'text-[rgb(var(--state-danger-fg))]' : item.status === 'done' ? 'text-[rgb(var(--crayon-teal-ink))]' : 'text-[rgb(var(--text-tertiary))]')} aria-hidden="true">
          {item.status === 'running' ? <Loader2 className="h-4 w-4 animate-spin" /> : item.status === 'done' ? <CheckCircle2 className="h-4 w-4" /> : bad ? <AlertCircle className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{name}</b>
          <span className="text-xs text-[rgb(var(--text-secondary))]">{formatFileSize(item.file.size)} · {status}</span>
        </span>
        {item.status === 'failed' && onRetry && (
          <Button type="button" size="sm" variant="outline" onClick={() => onRetry(item)}>{t('content.upload.retry')}</Button>
        )}
        {item.status !== 'running' && item.status !== 'done' && onRemove && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(item)} aria-label={t('content.upload.remove', { name })}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      {item.status === 'running' && (
        <span
          role="progressbar"
          aria-label={t('content.upload.progress', { name })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="block h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]"
        >
          <span className="block h-full rounded-full bg-[rgb(var(--crayon-teal))] transition-all" style={{ width: `${percent}%` }} />
        </span>
      )}
      {item.error && <p role="alert" className="text-xs text-[rgb(var(--state-danger-fg))]">{item.error}</p>}
    </li>
  )
}
