/**
 * A list's search in the dock (DK-13, kit `finder` / `openFind`): the field
 * takes the dock's place and narrows the list as you type; the card above says
 * how many match and offers the rest of the school. Cancel or Escape clears
 * the query and brings the dock back.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Filter, Search, X } from 'lucide-react'
import { cn, useKeyboardInset } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { useTranslation } from '@edforge/i18n'
import type { DockFind as Find } from '@edforge/config/dock-place'
import { openSearch } from '@edforge/config/search-channel'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'

/**
 * The field's words. A page may hold its query in the address, which follows a
 * keystroke later: its own echoes are passed over, and only a change from
 * elsewhere (the page's "Clear search") replaces what is typed.
 */
function useTyped(value: string, onChange: (value: string) => void) {
  const [text, setText] = useState(value)
  const sent = useRef<string[]>([])
  useEffect(() => {
    const echo = sent.current.indexOf(value)
    if (echo >= 0) {
      sent.current.splice(0, echo + 1)
      return
    }
    sent.current = []
    setText(value)
  }, [value])
  const type = (next: string) => {
    sent.current.push(next)
    setText(next)
    onChange(next)
  }
  return [text, type] as const
}

export function DockFind({ find, device, focus, onStop }: { find: Find; device: 'phone' | 'ipad'; focus: boolean; onStop: () => void }) {
  const { t, i18n } = useTranslation('nav')
  const [text, type] = useTyped(find.value, find.onChange)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  // Inside the tap that opened it (the dock flushes), so iOS raises the keyboard. A field opened by the
  // address takes no focus: the person came to read the list.
  useLayoutEffect(() => {
    if (focus) input.current?.focus({ preventScroll: true })
  }, [focus])
  const lift = useKeyboardInset()
  const query = text.trim()
  const { matches, wider } = find
  return (
    <>
      <div role="status" data-device={device} data-search-surface="" className="ef-dk-found" style={lift ? { bottom: lift + 74 } : undefined}>
        {query ? (
          <>
            {matches !== undefined && (
              <p>{matches ? t('dock.find.count', { count: matches, n: new Intl.NumberFormat(i18n.language).format(matches) }) : t('dock.find.none', { query })}</p>
            )}
            {matches === 0 && wider && (
              <button type="button" className={cn('ef-dk-r', FOCUS)} onClick={wider.onPress}>
                <Filter aria-hidden="true" strokeWidth={1.75} />
                <span>{t('dock.find.wider', { label: wider.label })}</span>
              </button>
            )}
            <button type="button" className={cn('ef-dk-r', FOCUS)} onClick={() => openSearch(query)}>
              <Search aria-hidden="true" strokeWidth={1.75} />
              <span>{t('dock.find.everywhere', { query })}</span>
            </button>
          </>
        ) : null}
      </div>
      <div
        data-device={device}
        data-dock-field=""
        data-search-surface=""
        className="ef-dock ef-dk-fieldrow"
        style={lift ? { bottom: lift + 8 } : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            onStop()
          }
          // A slash typed here is a slash, not the shortcut that opens search.
          if (e.key === '/') e.stopPropagation()
        }}
      >
        <div className="ef-dk-field ef-glass">
          <label htmlFor={id}>
            <Search aria-hidden="true" strokeWidth={1.75} />
          </label>
          <Input
            ref={input}
            id={id}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder={find.placeholder}
            aria-label={find.placeholder}
            value={text}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </div>
        <button type="button" aria-label={t('dock.find.cancel')} onClick={onStop} className={cn('ef-dock-circ ef-glass', FOCUS)}>
          <X aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
    </>
  )
}
