/**
 * The first page of the file the Print button would give, drawn where a paper
 * sits. Never a look-alike: until the file is drawn it says what it is waiting
 * for. The page's words are repeated off screen so they can be read aloud.
 */
import { Fragment, useEffect, useRef, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { ErrorState } from '../states/ErrorState'
import { loadPdfjs } from './load-pdfjs'

export interface PdfPaperProps {
  /** The printed file itself. Undefined while it is being fetched. */
  file?: Blob
  /** What the paper is: "Invoice INV-2026-0412". */
  label: string
  /** Fetching the file failed. */
  failed?: boolean
  offline?: boolean
  onRetry?: () => void
  className?: string
  /** The file carries the school's own colour or letterhead, which a drawn page can't be measured for. */
  marked?: boolean
}

/** Sharp on a phone without a canvas too large for iOS to hold. */
const MAX_DENSITY = 3

export function PdfPaper({ file, label, failed, offline, onRetry, className, marked }: PdfPaperProps) {
  const { t } = useTranslation('common')
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const [drawn, setDrawn] = useState<{ file: Blob; words: string[] }>()
  const [broken, setBroken] = useState<Blob>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const el = box.current
    if (!el) return
    setWidth(el.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!file || !width) return
    let stopped = false
    let close: (() => void) | undefined
    void (async () => {
      try {
        const pdfjs = await loadPdfjs()
        const data = new Uint8Array(await file.arrayBuffer())
        if (stopped) return
        const task = pdfjs.getDocument({ data })
        close = () => void task.destroy()
        const page = await (await task.promise).getPage(1)
        const text = await page.getTextContent()
        const target = canvas.current
        if (stopped || !target) return
        const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY)
        const viewport = page.getViewport({ scale: (width * density) / page.getViewport({ scale: 1 }).width })
        target.width = Math.floor(viewport.width)
        target.height = Math.floor(viewport.height)
        await page.render({ canvas: target, viewport }).promise
        if (stopped) return
        const words = text.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
          .join('')
          .split('\n')
          .map((line) => line.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
        setDrawn({ file, words })
      } catch {
        if (!stopped) setBroken(file)
      }
    })()
    return () => {
      stopped = true
      close?.()
    }
  }, [file, width, attempt])

  const unreadable = failed || (!!file && broken === file)
  const ready = !!file && drawn?.file === file && !unreadable
  const retry = () => {
    setBroken(undefined)
    setAttempt((n) => n + 1)
    onRetry?.()
  }

  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      aria-busy={!ready && !unreadable && !offline}
      data-clarity-mask="true"
      data-surface={marked ? 'light' : undefined}
      className={cn('sp-receipt relative w-full overflow-hidden p-0! shadow-raised', !ready && 'aspect-[595/842]', className)}
    >
      <canvas ref={canvas} aria-hidden="true" className={cn('block h-auto w-full', !ready && 'invisible absolute')} />
      {ready ? (
        <div className="sr-only">
          {drawn.words.map((line, i) => (
            <Fragment key={i}>
              {line}
              <br />
            </Fragment>
          ))}
        </div>
      ) : unreadable ? (
        <ErrorState size="inline" title={t('pdfPaper.failed', { defaultValue: "Couldn't show this document" })} onRetry={retry} />
      ) : offline ? (
        <p role="status" className="ef-fresh offline-line sp-soft p-7">
          <WifiOff aria-hidden="true" />
          {t('pdfPaper.offline', { defaultValue: 'Connect to see this document' })}
        </p>
      ) : (
        <p role="status" className="sp-soft p-7">
          {t('pdfPaper.loading', { defaultValue: 'Loading the document' })}
        </p>
      )}
    </div>
  )
}
