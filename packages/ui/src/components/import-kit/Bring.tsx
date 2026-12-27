import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { ChevronRight, FileSpreadsheet, Upload, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn, focusRing } from '../../utils'
import { buttons, card, sectionTitle, tile } from './styles'
import { useImportNumber } from './number'

export interface BringDropZoneProps {
  title: string
  /** What can come in, in the school's words: "An Excel or CSV file, cells pasted from Google Sheets…". */
  description: string
  /** The chosen or dropped files, untouched: the kit never reads them. */
  onFiles: (files: File[]) => void
  /** Offers "Paste cells" when given; the page reads the clipboard. */
  onPaste?: () => void
  /** File input `accept`, e.g. ".xlsx,.xls,.csv". */
  accept?: string
  multiple?: boolean
  disabled?: boolean
  icon?: LucideIcon
  className?: string
}

export function BringDropZone({
  title,
  description,
  onFiles,
  onPaste,
  accept,
  multiple,
  disabled,
  icon: Icon = FileSpreadsheet,
  className,
}: BringDropZoneProps) {
  const { t } = useTranslation('common')
  const input = useRef<HTMLInputElement>(null)
  const descId = useId()
  const [over, setOver] = useState(false)

  const take = (list: FileList | null) => {
    const files = list ? Array.from(list) : []
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (!disabled) take(e.dataTransfer.files)
  }

  return (
    <section
      aria-label={title}
      data-over={over || undefined}
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'flex flex-col items-center gap-3 rounded-[16px] border-[1.5px] border-dashed bg-[rgb(var(--background-secondary))] px-6 py-12 text-center',
        'transition-colors duration-150',
        over ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))]' : 'border-[rgb(var(--separator))]',
        className,
      )}
    >
      <span aria-hidden="true" className={cn(tile, 'h-12 w-12 rounded-[12px]')}>
        <Icon className="h-6.5 w-6.5" strokeWidth={2} />
      </span>
      <h2 className={cn(sectionTitle, 'px-0')}>{title}</h2>
      <p id={descId} className="m-0 max-w-110 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
        {description}
      </p>
      <span className="flex flex-wrap justify-center gap-2">
        <button type="button" className={buttons.gray} disabled={disabled} aria-describedby={descId} onClick={() => input.current?.click()}>
          <Upload aria-hidden="true" className="h-4 w-4" />
          {t('importKit.bring.chooseFile')}
        </button>
        {onPaste && (
          <button type="button" className={buttons.plain} disabled={disabled} onClick={onPaste}>
            {t('importKit.bring.pasteCells')}
          </button>
        )}
      </span>
      <input
        ref={input}
        type="file"
        hidden
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          take(e.target.files)
          e.target.value = ''
        }}
      />
    </section>
  )
}

export interface BringSource {
  id: string
  icon: LucideIcon
  title: string
  description: string
  onSelect: () => void
}

/** The ways in, one choice each: a photo, a spreadsheet, a template to fill first. */
export function BringSourceList({ sources, note, className }: { sources: readonly BringSource[]; note?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex max-w-160 flex-col gap-2.5', className)}>
      {sources.map(({ id, icon: Icon, title, description, onSelect }) => (
        <button
          key={id}
          type="button"
          onClick={onSelect}
          className={cn(
            'flex w-full items-center gap-3.5 rounded-[14px] bg-[rgb(var(--background-secondary))] p-4 text-start text-[rgb(var(--text-primary))]',
            'transition-colors duration-150 hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]',
            focusRing,
          )}
        >
          <span aria-hidden="true" className={cn(tile, 'h-12 w-12 rounded-[12px]')}>
            <Icon className="h-6.5 w-6.5" strokeWidth={2} />
          </span>
          <span className="min-w-0">
            <b className="block text-base leading-5.5 font-semibold">{title}</b>
            <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{description}</span>
          </span>
        </button>
      ))}
      {note && <p className="m-0 mt-1.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{note}</p>}
    </div>
  )
}

export interface BringSheetTab {
  id: string
  name: string
  /** Rows of people found in the tab; leave out when none. */
  rowCount?: number
  /** A few names from it, or why it's not the one ("No student names in it"). */
  sample: string
}

/** A workbook with several tabs: which one has the people. */
export function BringSheetPicker({
  question,
  tabs,
  onPick,
  allTabs,
  className,
}: {
  question: string
  tabs: readonly BringSheetTab[]
  onPick: (tabId: string) => void
  allTabs?: { label: string; onSelect: () => void }
  className?: string
}) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  return (
    <section className={cn('flex flex-col gap-2', className)}>
      <h2 className={sectionTitle}>{question}</h2>
      <div className="overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))]">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onPick(tab.id)}
            className={cn(
              'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start',
              i > 0 && 'border-t-[0.5px] border-[rgb(var(--separator))]',
              'hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]',
              focusRing,
            )}
          >
            <span aria-hidden="true" className={cn(tile, 'h-8 w-8 rounded-[8px]')}>
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">
                {tab.name}
                {tab.rowCount ? ` · ${t('importKit.rows', { count: tab.rowCount, n: n(tab.rowCount) })}` : ''}
              </span>
              <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{tab.sample}</span>
            </span>
            <ChevronRight aria-hidden="true" className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
          </button>
        ))}
      </div>
      {allTabs && (
        <button type="button" className={cn(buttons.gray, 'mt-2 self-start')} onClick={allTabs.onSelect}>
          {allTabs.label}
        </button>
      )}
    </section>
  )
}

/** The line under the drop zone that offers the template: "Not sure about the columns? Download the template, with…". */
export function ImportTemplateNote({
  lead,
  link,
  rest,
  className,
}: {
  lead: string
  link: { label: string; href?: string; onSelect?: () => void }
  rest?: string
  className?: string
}) {
  return (
    <p className={cn('m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]', className)}>
      {lead}
      <a
        href={link.href ?? '#'}
        onClick={(e) => {
          if (!link.onSelect) return
          e.preventDefault()
          link.onSelect()
        }}
        className={cn('text-[rgb(var(--tint))] underline', focusRing)}
      >
        {link.label}
      </a>
      {rest}
    </p>
  )
}

/** The file waits on this device for the network; the page can be left. */
export function BringWaiting({ fileName, status, note, className }: { fileName: string; status: string; note?: string; className?: string }) {
  return (
    <div className={cn(card, 'p-4 md:p-5', className)}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={cn(tile, 'h-8 w-8 rounded-[8px]')}>
          <FileSpreadsheet className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block text-base leading-6 font-semibold">{fileName}</b>
          <div className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{status}</div>
        </div>
      </div>
      {note && <p className="m-0 mt-3 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{note}</p>}
    </div>
  )
}
