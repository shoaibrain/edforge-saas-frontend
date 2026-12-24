/**
 * Go to and Go back to (design 2.0.2, kit shell.js `openGo` / `openTrail`):
 * a card that rises from the foot of the screen when you hold Today or Back,
 * or press the up arrow on them. Go to lists the area's places, then every
 * place; Go back to lists Today, the pages you came through and the page Back
 * opens, last. A row goes there and the card closes; the scrim or Escape
 * closes it and hands focus back to the button you held.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'
import { cn } from '@edforge/ui'

export interface GoRow {
  key: string
  label: string
  /** Where you are now (Go to): bold, ticked, aria-current. */
  on?: boolean
  onSelect: () => void
}

export interface GoSection {
  heading?: string
  rows: GoRow[]
}

export function GoCard({ title, sections, device, onClose }: {
  title: string
  sections: GoSection[]
  device: 'phone' | 'ipad'
  /** `refocus`: hand focus back to the button that opened the card (not after a row, which moves on). */
  onClose: (refocus: boolean) => void
}) {
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    card.current?.querySelector<HTMLElement>('[data-go-row]')?.focus()
  }, [])
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose(true)
      return
    }
    if (e.key !== 'Tab') return
    const rows = [...(card.current?.querySelectorAll<HTMLElement>('[data-go-row]') ?? [])]
    if (rows.length === 0) return
    const at = rows.indexOf(document.activeElement as HTMLElement)
    const next = e.shiftKey ? (at <= 0 ? rows.length - 1 : at - 1) : at === rows.length - 1 ? 0 : at + 1
    e.preventDefault()
    rows[next].focus()
  }
  return createPortal(
    <div data-dock-go="" data-device={device} className="ef-dk-go">
      <div aria-hidden="true" data-go-scrim="" className="ef-dk-scrim" onClick={() => onClose(true)} />
      <div ref={card} role="dialog" aria-modal="true" aria-label={title} onKeyDown={onKeyDown} className="ef-dk-card">
        <h2>{title}</h2>
        {sections.map((section, i) => (
          <div key={section.heading ?? i}>
            {section.heading && <h3>{section.heading}</h3>}
            <div className="ef-dk-group">
              {section.rows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  data-go-row=""
                  aria-current={row.on ? 'page' : undefined}
                  onClick={() => {
                    onClose(false)
                    row.onSelect()
                  }}
                  className={cn('ef-dk-g', row.on && 'ef-dk-g-on')}
                >
                  {row.label}
                  {row.on && <Check aria-hidden="true" className="h-4.5 w-4.5" />}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  )
}
