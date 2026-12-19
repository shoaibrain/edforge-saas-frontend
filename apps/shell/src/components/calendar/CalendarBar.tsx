/**
 * The one row under the title (FS-20, CL-1): who it is for (the lens), one
 * Layers button whose dots are the key (filled when shown, a ring when hidden,
 * "4 of 6" when any are off) that opens a checklist, and Find as an icon that
 * opens into a field. No count lines. Week, Day, Month, Year and Schedule draw
 * this row; on a phone the lens drops "Showing" so both fit on one line.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn, focusRingInset } from '@edforge/ui'
import type { CalendarLens, LensWord } from '../../lib/calendar/lens'
import type { LayerId } from '../../lib/calendar/search'
import { LayerDot } from './LayerDot'

interface CalendarBarLayer {
  id: LayerId
  on: boolean
}

export interface CalendarBarProps {
  lens: { word: LensWord; options: readonly { id: CalendarLens; word: LensWord }[]; onChange: (id: CalendarLens) => void }
  layers: readonly CalendarBarLayer[]
  onToggleLayer: (id: LayerId, on: boolean) => void
  find: { open: boolean; query: string; onOpen: () => void; onClose: () => void; onQuery: (query: string) => void; inputRef: RefObject<HTMLInputElement | null> }
  /** What Find says it looks for; "Find an event" when not given. */
  findLabel?: string
  /** Phone: the lens drops "Showing". */
  compact?: boolean
  className?: string
}

function useMenu() {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open])
  useEffect(() => {
    if (open) wrap.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus()
  }, [open])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    if (items.length === 0) return
    e.preventDefault()
    const at = items.indexOf(document.activeElement as HTMLElement)
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }
  return { open, setOpen, wrap, trigger, onKeyDown }
}

const pill =
  'inline-flex h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-secondary))] px-3.5 text-sm font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] whitespace-nowrap'

export function CalendarBar({ lens, layers, onToggleLayer, find, compact, className, findLabel: findWord }: CalendarBarProps) {
  const { t, i18n } = useTranslation('calendar')
  const lensMenu = useMenu()
  const layerMenu = useMenu()
  const off = layers.filter((l) => !l.on).length
  const lensName = t(`bar.lens.${lens.word}`)
  const findLabel = findWord ?? t('bar.find')
  const canPick = lens.options.length > 1

  return (
    <div role="toolbar" aria-label={t('bar.label')} className={cn('flex flex-wrap items-center gap-2', className)}>
      <div ref={lensMenu.wrap} onKeyDown={lensMenu.onKeyDown} className="relative">
        <button
          ref={lensMenu.trigger}
          type="button"
          aria-haspopup={canPick ? 'menu' : undefined}
          aria-expanded={canPick ? lensMenu.open : undefined}
          aria-label={t('bar.showingLens', { lens: lensName })}
          onClick={() => canPick && lensMenu.setOpen((o) => !o)}
          className={cn(pill, lens.word !== 'school' && 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', !canPick && 'cursor-default', focusRingInset)}
        >
          {!compact && <span>{t('bar.showing')}</span>}
          <b className="font-semibold">{lensName}</b>
          {canPick && <ChevronDown aria-hidden="true" className="h-4 w-4" />}
        </button>
        {lensMenu.open && (
          <div
            role="menu"
            aria-label={t('bar.lensMenu')}
            className="absolute start-0 top-[calc(100%+6px)] z-30 flex min-w-56 flex-col rounded-2xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] p-1.5 shadow-popover"
          >
            {lens.options.map((option) => (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={option.word === lens.word}
                onClick={() => {
                  lens.onChange(option.id)
                  lensMenu.setOpen(false)
                  lensMenu.trigger.current?.focus()
                }}
                className={cn('flex min-h-11 items-center gap-3 rounded-xl px-3 text-start text-sm text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', focusRingInset)}
              >
                <span className="flex h-4 w-4 items-center justify-center">{option.word === lens.word && <Check aria-hidden="true" className="h-4 w-4" />}</span>
                {t(`bar.lens.${option.word}`)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={layerMenu.wrap} onKeyDown={layerMenu.onKeyDown} className="relative">
        <button
          ref={layerMenu.trigger}
          type="button"
          aria-haspopup="menu"
          aria-expanded={layerMenu.open}
          onClick={() => layerMenu.setOpen((o) => !o)}
          className={cn(pill, off > 0 && 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', focusRingInset)}
        >
          {t('bar.layers')}
          <span aria-hidden="true" className="inline-flex gap-1">
            {layers.map((l) => (
              <LayerDot key={l.id} layer={l.id} off={!l.on} />
            ))}
          </span>
          {off > 0 && <span className="text-sm font-medium">{t('bar.layersOn', { on: localDigits(layers.length - off, i18n.language), total: localDigits(layers.length, i18n.language) })}</span>}
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
        </button>
        {layerMenu.open && (
          <div
            role="menu"
            aria-label={t('bar.layers')}
            className="absolute start-0 top-[calc(100%+6px)] z-30 flex min-w-56 flex-col rounded-2xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] p-1.5 shadow-popover"
          >
            {layers.map((l) => (
              <button
                key={l.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={l.on}
                onClick={() => onToggleLayer(l.id, !l.on)}
                className={cn('flex min-h-11 items-center gap-3 rounded-xl px-3 text-start text-sm text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', focusRingInset)}
              >
                <span className="flex h-4 w-4 items-center justify-center text-[rgb(var(--tint-ink))]">{l.on && <Check aria-hidden="true" className="h-4 w-4" />}</span>
                <LayerDot layer={l.id} off={!l.on} />
                {t(`bar.names.${l.id}`)}
              </button>
            ))}
          </div>
        )}
      </div>

      {!compact && (
        <div className="ms-auto">
          {find.open ? (
            <label className="flex h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-secondary))] px-3 shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]">
              <Search aria-hidden="true" className="h-4 w-4 text-[rgb(var(--text-secondary))]" />
              <input
                // allow-native-form-control: a bare find field inside the bar's own pill; Input would add a second shell
                ref={find.inputRef}
                type="search"
                value={find.query}
                aria-label={findLabel}
                placeholder={findLabel}
                onChange={(e) => find.onQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation()
                    find.onClose()
                  }
                }}
                className="w-56 bg-transparent text-sm text-[rgb(var(--text-primary))] outline-none placeholder:text-[rgb(var(--text-secondary))]"
              />
            </label>
          ) : (
            <button
              type="button"
              aria-label={findLabel}
              title={findLabel}
              onClick={find.onOpen}
              className={cn('flex h-9 w-9 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]', focusRingInset)}
            >
              <Search aria-hidden="true" className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
