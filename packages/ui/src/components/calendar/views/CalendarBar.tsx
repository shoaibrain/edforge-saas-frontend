/**
 * The row above every calendar view: whom it shows, the layers with what each
 * holds, and Find. The layers are the colour key, always in sight: a tap hides
 * one, pressing and holding shows it alone (CL-8). On a phone the layers stand
 * in one button and open as a sheet.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { PlainInput } from '../../forms'
import { Sheet } from '../../Sheet'
import { CALENDAR_LAYERS, type CalendarLayerDef, type KindRegistry, type LayerId, type LayerState } from '../engine'
import { isTypingTarget } from '../useCalendarKeyboard'
import { KindMark, KindTile } from './KindMark'
import { usePressHold } from './usePressHold'

export interface CalendarBarProps {
  /** Whose calendar it is; `narrowed` when it is less than the whole school. */
  showing: { name: string; narrowed?: boolean }
  /** From the engine's read. A layer nobody answered for is left out. */
  layers: readonly LayerState[]
  kinds: KindRegistry
  onToggle: (layer: LayerId) => void
  onAlone: (layer: LayerId, all: readonly LayerId[]) => void
  /** The week counts what each layer holds. */
  counts?: boolean
  find: string
  onFind: (find: string) => void
  /** "Find a class, room or event". */
  findHint?: string
  phone?: boolean
  words?: BarWords
  className?: string
}

export interface BarWords {
  show: string
  showing: string
  layers: string
  layersNote: string
  hidden: string
  hiddenCount: (count: number) => string
  thisWeek: (count: number) => string
  find: string
  close: string
}

export const BAR_WORDS: BarWords = {
  show: 'Show',
  showing: 'Showing',
  layers: 'Layers',
  layersNote: 'Tap to show or hide. Hold to show one alone.',
  hidden: 'hidden',
  hiddenCount: (count) => `${count} hidden`,
  thisWeek: (count) => `${count} this week`,
  find: 'Find a class, room or event',
  close: 'Close',
}

interface Layer extends CalendarLayerDef {
  kind: string
  on: boolean
  /** Holidays are never counted: a closed day is one thing however many it closes. Nor is a layer that could not be read and so has nothing to show. */
  count?: number
}

/** A week with nothing on a layer leaves it out of the key. */
const inView = (layer: Layer) => layer.count !== 0

export function CalendarBar({ showing, layers, kinds, onToggle, onAlone, counts = false, find, onFind, findHint, phone = false, words = BAR_WORDS, className }: CalendarBarProps) {
  const shown = CALENDAR_LAYERS.flatMap((layer): Layer[] => {
    const state = layers.find((each) => each.id === layer.id)
    if (!state || state.absent) return []
    return [
      {
        ...layer,
        kind: kinds.kindsOf(layer.id)[0]!.id,
        on: !state.hidden && !state.unavailable,
        ...(counts && layer.id !== 'holidays' && !(state.unavailable && state.count === 0) && { count: state.count }),
      },
    ]
  })
  const all = shown.map((layer) => layer.id)
  const press = { onToggle, onAlone: (layer: LayerId) => onAlone(layer, all) }
  const bar = useRef<HTMLDivElement>(null)
  useBarHeight(bar)
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label={words.show}
      className={cn(
        'sticky top-[var(--ef-bar-h,0px)] z-[8] -mx-2 flex items-center gap-2 rounded-b-[14px] bg-background-primary p-2',
        phone ? 'flex-nowrap' : 'flex-wrap',
        className,
      )}
    >
      <Pill on={showing.narrowed} label={`${words.showing}: ${showing.name}`} popup="menu">
        {!phone && <span>{words.showing}</span>}
        <b className="whitespace-nowrap font-semibold">{showing.name}</b>
      </Pill>
      {phone ? (
        <LayersButton layers={shown} kinds={kinds} words={words} {...press} />
      ) : (
        <>
          <div role="group" aria-label={words.layers} className="flex min-w-0 flex-wrap items-center gap-1.5">
            {shown.filter(inView).map((layer) => (
              <LayerChip key={layer.id} layer={layer} kinds={kinds} words={words} {...press} />
            ))}
          </div>
          <Find find={find} onFind={onFind} hint={findHint ?? words.find} />
        </>
      )}
    </div>
  )
}

/** Tells the view under it how tall the bar is, so its day headings stick below the bar and not behind it. */
function useBarHeight(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    const room = el?.parentElement
    if (!el || !room) return
    const tell = () => room.style.setProperty('--ef-cal-bar-h', `${el.offsetHeight}px`)
    tell()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(tell)
    watch?.observe(el)
    return () => {
      watch?.disconnect()
      room.style.removeProperty('--ef-cal-bar-h')
    }
  }, [ref])
}

function Pill({ on = false, label, popup, onPress, children }: { on?: boolean; label: string; popup: 'menu' | 'dialog'; onPress?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-haspopup={popup}
      aria-label={label}
      onClick={onPress}
      className={cn(
        'inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-full border-0 pl-3.5 pr-3 text-sm font-medium leading-5.5 touch:h-11 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)]',
        on ? 'bg-tint-soft text-tint-ink' : 'bg-background-secondary text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]',
        focusRing,
      )}
    >
      {children}
      <ChevronDown aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={1.75} />
    </button>
  )
}

interface PressProps {
  onToggle: (layer: LayerId) => void
  onAlone: (layer: LayerId) => void
}

interface LayerProps extends PressProps {
  layer: Layer
  kinds: KindRegistry
  words: BarWords
}

/** A hold must not select the word or call up the browser's own menu. */
const HOLDS = 'cursor-pointer select-none touch-manipulation [-webkit-touch-callout:none]'

function LayerChip({ layer, kinds, words, onToggle, onAlone }: LayerProps) {
  const press = usePressHold(() => onToggle(layer.id), () => onAlone(layer.id))
  return (
    <button
      type="button"
      {...press}
      aria-pressed={layer.on}
      aria-label={[layer.word, layer.count, !layer.on && words.hidden].filter((part) => part !== undefined && part !== false).join(', ')}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border-0 bg-transparent px-2.5 text-phone-footnote font-medium leading-4 hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_5%,transparent)] touch:h-9',
        HOLDS,
        layer.on
          ? 'text-text-primary shadow-[inset_0_0_0_1px_rgb(var(--separator))]'
          : 'text-text-tertiary shadow-[inset_0_0_0_1px_color-mix(in_srgb,rgb(var(--separator))_60%,transparent)]',
        focusRing,
      )}
    >
      <KindMark kind={layer.kind} kinds={kinds} className={layer.on ? undefined : 'text-text-tertiary'} />
      <span className={cn(!layer.on && 'line-through decoration-1')}>{layer.short ?? layer.word}</span>
      {layer.count !== undefined && <i className="font-medium not-italic tabular-nums text-text-secondary">{layer.count}</i>}
    </button>
  )
}

/** As many marks as fit beside the word. */
const MARKS = 5

function LayersButton({ layers, kinds, words, ...press }: PressProps & { layers: readonly Layer[]; kinds: KindRegistry; words: BarWords }) {
  const [open, setOpen] = useState(false)
  const off = layers.filter((layer) => !layer.on).length
  return (
    <>
      <Pill on={off > 0} label={off > 0 ? `${words.layers}, ${words.hiddenCount(off)}` : words.layers} popup="dialog" onPress={() => setOpen(true)}>
        <span className="inline-flex gap-0.5">
          {layers.filter((layer) => layer.on).slice(0, MARKS).map((layer) => (
            <KindMark key={layer.id} kind={layer.kind} kinds={kinds} />
          ))}
        </span>
        {off > 0 ? words.hiddenCount(off) : words.layers}
      </Pill>
      <Sheet open={open} onClose={() => setOpen(false)} title={words.layers} description={words.layersNote} closeLabel={words.close} closeOnBack>
        <div className="flex flex-col">
          {layers.filter(inView).map((layer) => (
            <LayerRow key={layer.id} layer={layer} kinds={kinds} words={words} {...press} />
          ))}
        </div>
      </Sheet>
    </>
  )
}

function LayerRow({ layer, kinds, words, onToggle, onAlone }: LayerProps) {
  const press = usePressHold(() => onToggle(layer.id), () => onAlone(layer.id))
  return (
    <button
      type="button"
      {...press}
      aria-pressed={layer.on}
      className={cn('flex min-h-13 w-full items-center gap-3 border-0 border-b-[0.5px] border-separator bg-transparent px-0.5 py-1.5 text-left last:border-b-0', HOLDS, focusRing)}
    >
      <KindTile kind={layer.kind} kinds={kinds} />
      <span className="flex min-w-0 flex-1 flex-col text-text-secondary">
        <b className="text-base font-semibold leading-5.25">{layer.word}</b>
        {layer.count !== undefined && <i className="text-phone-footnote not-italic leading-4.5">{words.thisWeek(layer.count)}</i>}
      </span>
      {layer.on && <Check aria-hidden="true" className="h-5 w-5 flex-none text-tint-ink" strokeWidth={1.75} />}
    </button>
  )
}

/** An icon until it is wanted, then a field. Slash opens it, Escape clears and closes it, and left empty it closes itself. */
function Find({ find, onFind, hint }: { find: string; onFind: (find: string) => void; hint: string }) {
  const [open, setOpen] = useState(find !== '')
  const field = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const wanted = useRef(false)
  const shown = open || find !== ''

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.preventDefault()
      wanted.current = true
      setOpen(true)
      field.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!wanted.current) return
    wanted.current = false
    if (shown) field.current?.focus()
    else button.current?.focus()
  }, [shown])

  if (!shown) {
    return (
      <button
        ref={button}
        type="button"
        aria-label={hint}
        aria-keyshortcuts="/"
        title={`${hint} · /`}
        onClick={() => {
          wanted.current = true
          setOpen(true)
        }}
        className={cn('ml-auto grid h-9 w-9 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-text-secondary hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_6%,transparent)]', focusRing)}
      >
        <Search aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
      </button>
    )
  }
  return (
    <label className="ml-auto flex h-8.5 w-75 min-w-0 items-center gap-2 rounded-[var(--radius-md)] bg-background-tertiary px-3 text-text-secondary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tint">
      <Search aria-hidden="true" className="h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
      <PlainInput
        ref={field}
        type="search"
        value={find}
        placeholder={hint}
        aria-label={hint}
        onChange={(event) => onFind(event.target.value)}
        onBlur={() => find === '' && setOpen(false)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          wanted.current = true
          onFind('')
          setOpen(false)
        }}
        className="flex-1 rounded-none px-0.5 py-px text-phone-subhead leading-5.5 text-text-primary placeholder:text-text-tertiary"
      />
    </label>
  )
}
