/**
 * Photos and PDFs in a conversation. A file is uploaded as soon as it is chosen,
 * then checked for safety by the server before it can be sent; the tile says where
 * it has got to. In the thread a file opens from a link that lasts a few minutes.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CircleAlert, Clock, FileText, FileX, Image as ImageIcon, X } from 'lucide-react'
import { MESSAGE_ATTACHMENT_MAX_BYTES, MESSAGE_ATTACHMENT_TYPES, MESSAGE_MAX_ATTACHMENTS } from '@aibrains/shared-types'
import { focusRing, PdfPaper, useOnlineStatus } from '@edforge/ui'
import { stripImageMetadata } from '@edforge/ui/photo'
import { useMessageFile, useMessageFileLink, useUploadMessageFile } from '@edforge/api-client/hooks'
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
  // What is sent may not be the chosen file itself: a photo goes without its details.
  const sentAs = useRef(new WeakMap<File, string>())
  const upload = useUploadMessageFile(schoolId, conversationId, role, (file, percent) => set(sentAs.current.get(file)!, { percent }))
  const started = useRef(new Set<string>())
  const set = (key: string, patch: Partial<DraftFile>) => change((all) => all.map((f) => (f.key === key ? { ...f, ...patch } : f)))

  useEffect(() => {
    if (!online) return
    for (const f of files) {
      if (f.status !== 'waiting' || !f.file || started.current.has(f.key)) continue
      started.current.add(f.key)
      set(f.key, { status: 'uploading', percent: undefined })
      const picked = f.file
      // A photo carries where it was taken; that never leaves the device.
      const ready = picked.type.startsWith('image/') ? stripImageMetadata(picked) : Promise.resolve(picked)
      ready
        .then((file) => {
          sentAs.current.set(file, f.key)
          return upload.mutateAsync(file)
        })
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
        return { key: crypto.randomUUID(), name: file.name, type: file.type, size: file.size, status: wrong ? 'wrongType' : big ? 'tooBig' : 'waiting', file: wrong || big ? undefined : file, preview: wrong || big ? undefined : file }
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

/** The chosen file, small: the photo itself, or a file mark for a PDF. */
function DraftPicture({ file }: { file?: Blob }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file?.type.startsWith('image/')) return
    const made = URL.createObjectURL(file)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])
  return (
    <span data-file-art="thumb" aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center overflow-hidden">
      {url ? <img src={url} alt="" className="h-10 w-10 rounded-[var(--radius-sm)] object-cover" /> : <FileText className="h-6 w-6 text-[rgb(var(--text-secondary))]" />}
    </span>
  )
}

/** The files above the message box, each with where it has got to. */
export function FileTray({ files, actions, schoolId, conversationId, role, online }: { files: DraftFile[]; actions: Actions; schoolId: string; conversationId: string; role: RoleContext; online: boolean }) {
  const { t, i18n } = useTranslation('messages')
  if (!files.length) return null
  const line = (f: DraftFile) => {
    if (f.status === 'waiting') return [<Clock key="i" aria-hidden="true" className="h-3.5 w-3.5" />, t(online ? 'files.uploading' : 'files.waiting')]
    if (f.status === 'uploading') return [null, f.percent === undefined ? t('files.uploading') : t('files.uploadingPercent', { percent: f.percent })]
    if (f.status === 'checking') return [<span key="i" aria-hidden="true" className="h-3 w-3 flex-none rounded-full border-2 border-[rgb(var(--track))] border-t-[rgb(var(--tint))] motion-safe:animate-spin" />, t('files.checking')]
    if (f.status === 'ready') return [<Check key="i" aria-hidden="true" strokeWidth={3} className="h-3.25 w-3.25 text-[rgb(var(--state-success-fg))]" />, t('files.ready', { size: sizeOf(f.size, i18n.language) })]
    return [<CircleAlert key="i" aria-hidden="true" className="h-3.5 w-3.5 flex-none" />, t(`files.${f.status}`)]
  }
  return (
    <ul aria-label={t('files.tray')} className="m-0 flex list-none flex-col gap-1.5 p-0">
      {files.map((f) => {
        const bad = BAD.includes(f.status)
        const rejected = f.status === 'rejected'
        return (
          <li key={f.key} data-clarity-mask="true" data-status={f.status} className={`flex items-center gap-2.5 rounded-[12px] py-2 pr-2 pl-2.5 ${rejected ? 'bg-[rgb(var(--state-danger-bg))]' : 'bg-[rgb(var(--background-tertiary))]'}`}>
            <DraftPicture file={f.preview} />
            <span className="min-w-0 flex-1">
              <b className={`block truncate text-sm leading-5 font-medium ${rejected ? 'text-[rgb(var(--state-danger-fg))]' : ''}`}>{f.name}</b>
              {f.status === 'uploading' && (
                <span role="progressbar" aria-label={t('files.uploading')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.percent} className="mt-1 mb-0.75 block h-1 overflow-hidden rounded-[2px] bg-[rgb(var(--track))]">
                  <span className="block h-full rounded-[2px] bg-[rgb(var(--tint))] transition-[width]" style={{ width: `${f.percent ?? 0}%` }} />
                </span>
              )}
              <small role={bad ? 'alert' : 'status'} className={`flex items-center gap-1.25 text-xs leading-4 ${bad ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]'}`}>
                {line(f)}
              </small>
            </span>
            {f.status === 'failed' && (
              <button type="button" onClick={() => actions.retry(f.key)} className={`min-h-9 cursor-pointer rounded-full border-0 bg-transparent px-2 text-sm font-semibold text-[rgb(var(--tint-ink))] ${focusRing}`}>
                {t('files.tryAgain')}
              </button>
            )}
            <button type="button" aria-label={t('files.remove', { name: f.name })} onClick={() => actions.remove(f.key)} className={`grid h-8 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent ${rejected ? 'px-2.5 text-sm leading-[1.55] font-semibold text-[rgb(var(--state-danger-fg))]' : 'w-8 text-[rgb(var(--text-secondary))]'} ${focusRing}`}>
              {rejected ? <span>{t('files.removeWord')}</span> : <X aria-hidden="true" className="h-4 w-4" />}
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

/**
 * A PDF's own first page, small. Until the file is here, or when it can't be
 * fetched, a plain file icon: never a page made to look like it.
 */
function FirstPage({ url, name }: { url?: string; name: string }) {
  const [file, setFile] = useState<Blob>()
  const [failed, setFailed] = useState(false)
  // The link changes every time it is asked for again; the file doesn't.
  const wanted = !file && !failed ? url : undefined
  useEffect(() => {
    if (!wanted) return
    const stop = new AbortController()
    fetch(wanted, { signal: stop.signal })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then(setFile, () => !stop.signal.aborted && setFailed(true))
    return () => stop.abort()
  }, [wanted])
  return (
    <span className="grid w-13 flex-none place-items-center">
      {file ? (
        <span data-file-art="page" className="block w-8.5">
          <span className="sr-only">PDF</span>
          <span aria-hidden="true">
            <PdfPaper file={file} label={name} silent className="rounded-none! bg-transparent! shadow-none! [&_[role=status]]:invisible" />
          </span>
        </span>
      ) : (
        <FileText aria-hidden="true" className="h-8 w-8 text-[rgb(var(--text-secondary))]" />
      )}
    </span>
  )
}

/** One file under a message. */
export function ThreadFile({ attachment: a, schoolId, conversationId, role, sender }: ThreadFileProps) {
  const { t, i18n } = useTranslation('messages')
  const read = useMessageFile(schoolId, conversationId, a.attachmentId, { role })
  const photo = a.fileType.startsWith('image/')
  const size = sizeOf(a.fileSize, i18n.language)
  const url = read.data?.downloadUrl
  const online = useOnlineStatus()
  const link = useMessageFileLink(schoolId, conversationId, role)
  const [notOpened, setNotOpened] = useState(false)

  if (read.state === 'missing') {
    return (
      <div data-clarity-mask="true" className="w-full max-w-90 rounded-[12px] bg-[rgb(var(--background-tertiary))] px-3 pt-0.5 pb-2.5">
        {/* Pressing it asks for the file again. */}
        <button type="button" onClick={() => void read.refetch()} className={`flex min-h-16 w-full cursor-pointer flex-col justify-center border-0 bg-transparent px-0 py-2 text-start text-[rgb(var(--text-primary))] ${focusRing}`}>
          <b className="block text-phone-subhead leading-5 font-semibold [overflow-wrap:anywhere]">{a.fileName}</b>
          <small className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{`${photo ? t('files.photoWord') : 'PDF'} · ${size}`}</small>
        </button>
        <p role="alert" data-file-gone={sender ? undefined : 'own'} className="m-0 mt-1 flex items-start gap-1.5 text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]">
          <FileX aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none" />
          <span>{sender ? t('files.goneAsk', { name: sender }) : t('files.goneOwn')}</span>
        </p>
      </div>
    )
  }
  // The link on the card may have run out, so each press asks for a new one. The
  // window is opened first: a browser blocks one opened after waiting.
  const open = () => {
    if (!online) return setNotOpened(true)
    const into = window.open('', '_blank')
    if (!into) return setNotOpened(true)
    into.opener = null
    into.document.head?.insertAdjacentHTML('beforeend', '<meta name="referrer" content="no-referrer">')
    setNotOpened(false)
    link.mutateAsync(a.attachmentId).then(
      (file) => {
        if (file.downloadUrl) into.location.replace(file.downloadUrl)
        else {
          into.close()
          void read.refetch()
        }
      },
      () => {
        into.close()
        setNotOpened(true)
        // A file that has gone is then said to be gone.
        void read.refetch()
      },
    )
  }
  // A link that couldn't be read is said, not left looking like any other file.
  const why = notOpened || read.state === 'failed' ? t(online ? 'files.notOpened' : 'files.offline') : undefined
  const trouble = why && (
    <p role="alert" className="m-0 flex items-start gap-1.5 px-3 pb-2.5 text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]">
      <CircleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none" />
      <span>{why}</span>
    </p>
  )
  // The picture's place is held while its link is asked for, so the thread doesn't move once it has opened at the newest message.
  if (photo && (url || read.state === 'loading')) {
    return (
      <a
        href={url ?? '#'}
        rel="noopener noreferrer"
        onClick={(e) => {
          e.preventDefault()
          open()
        }}
        aria-label={t('files.photo', { name: a.fileName, size })} data-clarity-mask="true" className={`block w-full max-w-90 overflow-hidden rounded-[12px] bg-[rgb(var(--background-tertiary))] no-underline shadow-[0_0_0_.5px_rgb(var(--separator))] ${focusRing}`}>
        <span className="flex h-57 md:h-62 justify-center bg-[rgb(var(--background-tertiary))] px-3 py-3.5">{url && <img data-file-art="photo" data-surface="paper" src={url} alt="" className="block h-full max-w-full rounded-[6px] object-contain" />}</span>
        <span className="block px-3 pt-1.75 pb-2 text-xs leading-4 text-[rgb(var(--text-secondary))]">
          {a.fileName} · {size}
        </span>
        {trouble}
      </a>
    )
  }
  const kind = photo ? t('files.photoWord') : 'PDF'
  return (
    <div data-clarity-mask="true" className="w-full max-w-90 rounded-[12px] bg-[rgb(var(--background-tertiary))] px-3 py-0.5">
      <button type="button" onClick={open} className={`flex min-h-16 w-full cursor-pointer items-center gap-3.5 border-0 bg-transparent px-0 py-2 text-start text-[rgb(var(--text-primary))] ${focusRing}`}>
        {photo ? <ImageIcon aria-hidden="true" className="h-8 w-13 flex-none text-[rgb(var(--text-secondary))]" /> : <FirstPage url={url} name={a.fileName} />}
        <span className="min-w-0">
          <b className="block text-phone-subhead leading-5 font-semibold [overflow-wrap:anywhere]">{a.fileName}</b>
          <small className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{read.data?.scan === 'pending' ? t('files.checking') : `${kind} · ${size}`}</small>
        </span>
      </button>
      <div className="-mx-3">{trouble}</div>
    </div>
  )
}
