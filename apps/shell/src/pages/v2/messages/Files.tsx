/**
 * Photos and PDFs in a conversation. A file is uploaded as soon as it is chosen,
 * then checked for safety by the server before it can be sent; the tile says where
 * it has got to. In the thread a file opens from a link that lasts a few minutes.
 */
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CircleAlert, Clock, FileText, FileX, Image as ImageIcon, LoaderCircle, X } from 'lucide-react'
import { MESSAGE_ATTACHMENT_MAX_BYTES, MESSAGE_ATTACHMENT_TYPES, MESSAGE_MAX_ATTACHMENTS } from '@aibrains/shared-types'
import { focusRing } from '@edforge/ui'
import { stripImageMetadata } from '@edforge/ui/photo'
import { useMessageFile, useUploadMessageFile } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'
import type { DraftFile } from './unsent'

/** The safety check is asked about again this often. */
const SCAN_EVERY_MS = 20_000

export const ACCEPTS = MESSAGE_ATTACHMENT_TYPES.join(',')
export const MOST_FILES = MESSAGE_MAX_ATTACHMENTS

export const sizeOf = (bytes: number, language: string) => {
  const [value, unit] = bytes >= 1024 * 1024 ? [bytes / 1024 / 1024, 'MB'] : [Math.max(1, bytes / 1024), 'KB']
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: unit === 'MB' ? 1 : 0 }).format(value)} ${unit}`
}

const codeOf = (error: unknown) => {
  const e = error as { code?: string; response?: { data?: { code?: string; errorCode?: string } } }
  return e?.response?.data?.code ?? e?.response?.data?.errorCode ?? e?.code
}

export interface DraftFilesProps {
  files: DraftFile[]
  change: (next: (files: DraftFile[]) => DraftFile[]) => void
  schoolId: string
  conversationId: string
  role: RoleContext
  online: boolean
  /** The server says the school doesn't take files. */
  onOff: () => void
}

/** What the person chose: adds it, uploads what is waiting while there is a connection. */
export function useDraftFiles({ files, change, schoolId, conversationId, role, online, onOff }: DraftFilesProps) {
  const upload = useUploadMessageFile(schoolId, conversationId, role)
  const started = useRef(new Set<string>())
  const set = (key: string, patch: Partial<DraftFile>) => change((all) => all.map((f) => (f.key === key ? { ...f, ...patch } : f)))

  useEffect(() => {
    if (!online) return
    for (const f of files) {
      if (f.status !== 'waiting' || !f.file || started.current.has(f.key)) continue
      started.current.add(f.key)
      set(f.key, { status: 'uploading' })
      const picked = f.file
      // A photo carries where it was taken; that never leaves the device.
      const ready = picked.type.startsWith('image/') ? stripImageMetadata(picked) : Promise.resolve(picked)
      ready
        .then((file) => upload.mutateAsync(file))
        .then(
          (attachmentId) => set(f.key, { status: 'checking', attachmentId, file: undefined }),
          (error) => {
            started.current.delete(f.key)
            if (codeOf(error) === 'MESSAGE_ATTACHMENTS_DISABLED') {
              change(() => [])
              onOff()
            } else set(f.key, { status: 'failed' })
          },
        )
    }
  })

  const add = (chosen: File[]) =>
    change((all) => [
      ...all,
      ...chosen.slice(0, Math.max(0, MOST_FILES - all.length)).map((file): DraftFile => {
        const wrong = !(MESSAGE_ATTACHMENT_TYPES as readonly string[]).includes(file.type)
        const big = file.size > MESSAGE_ATTACHMENT_MAX_BYTES
        return { key: crypto.randomUUID(), name: file.name, type: file.type, size: file.size, status: wrong ? 'wrongType' : big ? 'tooBig' : 'waiting', file: wrong || big ? undefined : file }
      }),
    ])

  return {
    add,
    remove: (key: string) => change((all) => all.filter((f) => f.key !== key)),
    retry: (key: string) => set(key, { status: 'waiting' }),
    checked: (key: string, status: 'ready' | 'rejected') => set(key, { status }),
  }
}

type Actions = ReturnType<typeof useDraftFiles>

/** Asks the server how the safety check went, until it has an answer. */
function Checking({ file, schoolId, conversationId, role, checked }: { file: DraftFile; schoolId: string; conversationId: string; role: RoleContext; checked: Actions['checked'] }) {
  const read = useMessageFile(schoolId, conversationId, file.attachmentId!, { role })
  const scan = read.data?.scan
  const again = useRef(read.refetch)
  again.current = read.refetch
  useEffect(() => {
    const timer = setInterval(() => again.current(), SCAN_EVERY_MS)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (scan === 'clean') checked(file.key, 'ready')
    if (scan === 'rejected') checked(file.key, 'rejected')
  }, [scan, file.key, checked])
  return null
}

const BAD: ReadonlyArray<DraftFile['status']> = ['rejected', 'failed', 'wrongType', 'tooBig']

/** The files above the message box, each with where it has got to. */
export function FileTray({ files, actions, schoolId, conversationId, role, online }: { files: DraftFile[]; actions: Actions; schoolId: string; conversationId: string; role: RoleContext; online: boolean }) {
  const { t, i18n } = useTranslation('messages')
  if (!files.length) return null
  const line = (f: DraftFile) => {
    if (f.status === 'waiting') return [<Clock key="i" aria-hidden="true" className="h-3.5 w-3.5" />, t(online ? 'files.uploading' : 'files.waiting')]
    if (f.status === 'uploading') return [<LoaderCircle key="i" aria-hidden="true" className="h-3.5 w-3.5 motion-safe:animate-spin" />, t('files.uploading')]
    if (f.status === 'checking') return [<LoaderCircle key="i" aria-hidden="true" className="h-3.5 w-3.5 motion-safe:animate-spin" />, t('files.checking')]
    if (f.status === 'ready') return [<Check key="i" aria-hidden="true" className="h-3.5 w-3.5" />, t('files.ready', { size: sizeOf(f.size, i18n.language) })]
    return [<CircleAlert key="i" aria-hidden="true" className="h-3.5 w-3.5" />, t(`files.${f.status}`)]
  }
  return (
    <ul aria-label={t('files.tray')} className="m-0 flex list-none flex-col gap-1.5 p-0">
      {files.map((f) => {
        const bad = BAD.includes(f.status)
        const Icon = f.type.startsWith('image/') ? ImageIcon : FileText
        return (
          <li key={f.key} data-clarity-mask="true" data-status={f.status} className="flex items-center gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] py-1.5 pr-1.5 pl-3">
            <Icon aria-hidden="true" className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" />
            <span className="min-w-0 flex-1">
              <b className="block text-sm font-semibold [overflow-wrap:anywhere]">{f.name}</b>
              <small role={bad ? 'alert' : 'status'} className={`flex items-center gap-1.5 text-phone-footnote ${bad ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]'}`}>
                {line(f)}
              </small>
            </span>
            {f.status === 'failed' && (
              <button type="button" onClick={() => actions.retry(f.key)} className={`min-h-9 cursor-pointer rounded-full border-0 bg-transparent px-2 text-sm font-semibold text-[rgb(var(--tint-ink))] ${focusRing}`}>
                {t('files.tryAgain')}
              </button>
            )}
            <button type="button" aria-label={t('files.remove', { name: f.name })} onClick={() => actions.remove(f.key)} className={`grid h-9 w-9 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[rgb(var(--text-secondary))] ${focusRing}`}>
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
            {f.status === 'checking' && <Checking file={f} schoolId={schoolId} conversationId={conversationId} role={role} checked={actions.checked} />}
          </li>
        )
      })}
    </ul>
  )
}

export interface ThreadFileProps {
  attachment: { attachmentId: string; fileName: string; fileType: string; fileSize: number }
  schoolId: string
  conversationId: string
  role: RoleContext
  /** Whom to ask when the file can't be opened any more; none for your own. */
  sender?: string
}

/** One file under a message. */
export function ThreadFile({ attachment: a, schoolId, conversationId, role, sender }: ThreadFileProps) {
  const { t, i18n } = useTranslation('messages')
  const read = useMessageFile(schoolId, conversationId, a.attachmentId, { role })
  const photo = a.fileType.startsWith('image/')
  const size = sizeOf(a.fileSize, i18n.language)
  const url = read.data?.downloadUrl

  if (read.state === 'missing') {
    return (
      <p role="alert" className="m-0 flex items-center gap-2 text-phone-footnote text-[rgb(var(--text-secondary))]">
        <FileX aria-hidden="true" className="h-4 w-4 flex-none" />
        <span>
          {a.fileName}. {sender ? t('files.goneAsk', { name: sender }) : t('files.gone')}
        </span>
      </p>
    )
  }
  // The link lasts a few minutes, so ask again if it is older than that.
  const open = () => {
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
    read.refetch()
  }
  if (photo && url) {
    return (
      <button type="button" onClick={open} aria-label={t('files.photo', { name: a.fileName, size })} data-clarity-mask="true" className={`cursor-pointer overflow-hidden rounded-[var(--radius-md)] border-0 bg-[rgb(var(--background-tertiary))] p-0 text-start ${focusRing}`}>
        <img src={url} alt="" className="block h-45 w-full object-cover" />
        <span className="block px-3 py-1.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
          {a.fileName} · {size}
        </span>
      </button>
    )
  }
  const kind = photo ? t('files.photoWord') : 'PDF'
  return (
    <button type="button" onClick={open} data-clarity-mask="true" className={`flex w-full max-w-90 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border-0 bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-start text-[rgb(var(--text-primary))] ${focusRing}`}>
      <FileText aria-hidden="true" className="h-8 w-8 flex-none text-[rgb(var(--text-secondary))]" />
      <span className="min-w-0">
        <b className="block text-sm font-semibold [overflow-wrap:anywhere]">{a.fileName}</b>
        <small className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{read.data?.scan === 'pending' ? t('files.checking') : `${kind} · ${size}`}</small>
      </span>
    </button>
  )
}
