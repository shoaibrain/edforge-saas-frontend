import { useEffect, useState } from 'react'
import { useOnlineStatus } from '@edforge/ui'

/**
 * The design's rule (kit/shell.js NEEDS_NET, FR-2): with no internet a button is
 * off when its words send, save, add, move money or make a file, even if it only
 * opens the page that does. Looking, finding, printing and what the app keeps stay on.
 */
const NEEDS_NET = /^(Add (staff|a grade|a room|a term|a bell|to the list|your new)|Admit a|Ask$|Ask (for leave|to refund|to void)|Assign \d|Bill students|Book a|Close the cash|copy this|Delete this|Export|Give (a bed|a login|homework)|Import$|Log a|Make a form|Mark as read|Message\b(?! (to each|tomorrow))|New$|Pay |Propose|Put on legal|Record$|Record (leave|and)|Refund payment|Remind|Send |Set homework|Sign and|Take (a )?payment|Tell |Turn down|Void receipt|Write to)/

/**
 * A ref for the page's root: under it, every link and button that rule names is
 * off while the browser is offline, however late the root is drawn.
 */
export function useOffOffline() {
  const online = useOnlineStatus()
  const [el, root] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (online || !el) return
    const mark = () => {
      for (const b of el.querySelectorAll('a, button')) {
        if (b.hasAttribute('data-off') || !NEEDS_NET.test(b.textContent?.trim() || b.getAttribute('aria-label') || '')) continue
        b.setAttribute('aria-disabled', 'true')
        b.setAttribute('data-off', '')
      }
    }
    const stop = (e: Event) => {
      if (!(e.target as Element).closest('[data-off]')) return
      e.preventDefault()
      e.stopPropagation()
    }
    mark()
    const drawn = new MutationObserver(mark)
    drawn.observe(el, { childList: true, subtree: true, characterData: true })
    el.addEventListener('click', stop, true)
    return () => {
      drawn.disconnect()
      el.removeEventListener('click', stop, true)
      for (const b of el.querySelectorAll('[data-off]')) {
        b.removeAttribute('aria-disabled')
        b.removeAttribute('data-off')
      }
    }
  }, [online, el])
  return root
}
