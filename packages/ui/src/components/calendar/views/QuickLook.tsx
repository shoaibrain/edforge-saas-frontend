/**
 * The quick look (CL-5): what an item is without leaving the calendar. One
 * content in three places: beside the item in the week, in a column beside the
 * schedule, and in a sheet on a phone. Its two buttons are the page's.
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { X } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { Sheet } from '../../Sheet'
import { glyphOf, type KindRegistry, type QuickLookModel, type StatusTone } from '../engine'
import { KindMark, KindTile, OrganizationMark } from './KindMark'

export interface QuickLookProps {
  look: QuickLookModel
  kinds: KindRegistry
  onClose: () => void
  /** The next step, filled, then the plain link to the item's own page. */
  actions?: ReactNode
  words?: LookWords
}

export interface LookWords {
  /** The schedule's column. */
  quickLook: string
  close: string
  fromOrganization: string
}

export const LOOK_WORDS: LookWords = { quickLook: 'Quick look', close: 'Close', fromOrganization: 'Set by the organization' }

const TONE: Record<StatusTone, string> = { warning: 'text-state-warning-fg', danger: 'text-state-danger-fg' }

function KindWord({ look, kinds, words }: { look: QuickLookModel; kinds: KindRegistry; words: LookWords }) {
  return (
    <>
      {kinds.layerOf(look.kind) && <KindMark kind={look.kind} kinds={kinds} className="mr-1.5" />}
      {look.fromOrganization && <OrganizationMark words={words.fromOrganization} />}
      {glyphOf(kinds, look.kind).word}
    </>
  )
}

function Heading({ look, kinds, onClose, words, titleId, inline }: Omit<QuickLookProps, 'actions'> & { words: LookWords; titleId: string; inline?: boolean }) {
  return (
    <>
      <div className="flex items-center gap-2.5">
        <KindTile kind={look.kind} kinds={kinds} large />
        <span className="flex-1 text-phone-footnote font-semibold leading-4.5 text-text-secondary">
          <KindWord look={look} kinds={kinds} words={words} />
        </span>
        <button
          type="button"
          aria-label={words.close}
          onClick={onClose}
          className={cn("relative grid h-8 w-8 cursor-pointer place-items-center rounded-full border-0 bg-background-tertiary text-text-secondary after:absolute after:-inset-1.5 after:content-['']", focusRing)}
        >
          <X aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
        </button>
      </div>
      <h2 id={titleId} className={cn("m-0 font-display tracking-normal [font-feature-settings:normal] [font-variation-settings:'wdth'_88]", inline ? 'mb-0.5 text-phone-body font-[650] leading-5.5' : 'text-lg font-semibold leading-6')}>
        {look.title}
      </h2>
    </>
  )
}

function Body({ look, kinds, actions }: Pick<QuickLookProps, 'look' | 'kinds' | 'actions'>) {
  return (
    <>
      <p className="m-0 text-sm leading-5 text-text-primary">
        {look.when}
        <span className="block text-phone-footnote leading-5 text-text-secondary">{look.time}</span>
      </p>
      <dl className="m-0">
        {look.facts.map((fact) => (
          <div key={fact.id ?? fact.label} className="flex justify-between gap-3 border-t-[0.5px] border-separator py-2 text-phone-footnote leading-4.5">
            <dt className="flex-none text-text-secondary">
              {fact.kind && <KindMark kind={fact.kind} kinds={kinds} className="mr-1.5" />}
              {fact.label}
            </dt>
            <dd className={cn('m-0 text-right font-semibold', fact.tone && TONE[fact.tone])}>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {look.say && <p className="m-0 text-sm leading-5 text-text-primary">{look.say}</p>}
      {actions && <div className="flex flex-wrap gap-2 touch:*:flex-1">{actions}</div>}
    </>
  )
}

/**
 * Escape closes the quick look wherever the focus is, and a press anywhere else
 * closes the popover; a press on another item is that item's to answer. The
 * item it was opened from takes the focus back.
 */
function useClose(ref: RefObject<HTMLElement | null>, id: string, onClose: () => void, outside: boolean): () => void {
  const close = () => {
    const back = document.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`)
    onClose()
    back?.focus({ preventScroll: true })
  }
  const latest = useRef({ close, onClose })
  latest.current = { close, onClose }
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]')
      if (dialog && dialog !== ref.current) return
      event.preventDefault()
      latest.current.close()
    }
    const onPress = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (!target || ref.current?.contains(target) || target.closest('[data-item]')) return
      latest.current.onClose()
    }
    document.addEventListener('keydown', onKey)
    if (outside) document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPress)
    }
  }, [ref, outside])
  return close
}

/** Beside the item, over the week. `BellWeek` places it. */
export function QuickLookPopover({ look, kinds, onClose, actions, words = LOOK_WORDS }: QuickLookProps) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const close = useClose(ref, look.id, onClose, true)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [look.id])
  return (
    <div
      key={look.id}
      ref={ref}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="flex w-84 flex-col gap-2.5 rounded-[18px] bg-background-elevated p-4 text-text-primary shadow-[var(--shadow-popover)] outline-none transition-[opacity,scale] duration-[var(--duration-base)] ease-[var(--ease-out)] starting:scale-98 starting:opacity-0 motion-reduce:transition-none"
    >
      <Heading look={look} kinds={kinds} onClose={close} words={words} titleId={titleId} />
      <Body kinds={kinds} look={look} actions={actions} />
    </div>
  )
}

/** The column beside the schedule; it stays in sight as the list scrolls. The row keeps the focus, so arrows and Tab go on from it. */
export function QuickLookColumn({ look, kinds, onClose, actions, words = LOOK_WORDS }: QuickLookProps) {
  const ref = useRef<HTMLElement>(null)
  const titleId = useId()
  const close = useClose(ref, look.id, onClose, false)
  return (
    <aside ref={ref} aria-label={words.quickLook} className="w-90 flex-none border-l-[0.5px] border-separator touch:w-80">
      <div className="sticky top-[calc(var(--ef-bar-h,0px)+var(--ef-cal-bar-h,0px))] flex flex-col gap-3 p-5">
        <Heading look={look} kinds={kinds} onClose={close} words={words} titleId={titleId} />
        <Body kinds={kinds} look={look} actions={actions} />
      </div>
    </aside>
  )
}

/** In the day's own column, among what needs someone. The item keeps the focus, as in the schedule. */
export function QuickLookInline({ look, kinds, onClose, actions, words = LOOK_WORDS }: QuickLookProps) {
  const ref = useRef<HTMLElement>(null)
  const titleId = useId()
  const close = useClose(ref, look.id, onClose, false)
  return (
    <section ref={ref} aria-labelledby={titleId} className="flex flex-col gap-3">
      <Heading inline look={look} kinds={kinds} onClose={close} words={words} titleId={titleId} />
      <Body kinds={kinds} look={look} actions={actions} />
    </section>
  )
}

/** On a phone, a sheet over the calendar. It keeps what it showed while it slides away. */
export function QuickLookSheet({ look, kinds, onClose, actions, words = LOOK_WORDS }: Omit<QuickLookProps, 'look'> & { look?: QuickLookModel }) {
  const last = useRef(look)
  if (look) last.current = look
  const shown = look ?? last.current
  if (!shown) return null
  return (
    <Sheet
      open={look !== undefined}
      onClose={onClose}
      closeLabel={words.close}
      closeOnBack
      title={
        <>
          <span className="mb-0.5 block font-sans text-phone-footnote font-semibold leading-4.5 text-text-secondary">
            <KindWord look={shown} kinds={kinds} words={words} />
          </span>{' '}
          {shown.title}
        </>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        <Body kinds={kinds} look={shown} actions={actions} />
      </div>
    </Sheet>
  )
}
