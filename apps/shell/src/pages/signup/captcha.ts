/**
 * Cloudflare Turnstile, invisible unless it needs a tap. With no site key (the
 * mocked build) there is no widget and the token is empty; the server refuses
 * an empty token.
 */
import { useCallback, useEffect, useRef } from 'react'

interface Turnstile {
  render(el: HTMLElement, options: { sitekey: string; appearance: 'interaction-only'; callback: (token: string) => void; 'expired-callback': () => void }): string
  reset(id: string): void
  remove(id: string): void
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

const SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export function useCaptcha() {
  const box = useRef<HTMLDivElement>(null)
  const token = useRef('')
  const widget = useRef<string | null>(null)

  useEffect(() => {
    if (!SITE_KEY) return
    const draw = () => {
      if (!box.current || !window.turnstile || widget.current !== null) return
      widget.current = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        appearance: 'interaction-only',
        callback: (t) => (token.current = t),
        'expired-callback': () => (token.current = ''),
      })
    }
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`)
    if (!script) {
      script = document.head.appendChild(Object.assign(document.createElement('script'), { src: SRC, async: true }))
    }
    script.addEventListener('load', draw)
    draw()
    return () => {
      script?.removeEventListener('load', draw)
      if (widget.current !== null) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  })

  /** A token works once: take it and ask for the next. */
  const take = useCallback(() => {
    const t = token.current
    token.current = ''
    if (widget.current !== null) window.turnstile?.reset(widget.current)
    return t
  }, [])

  return { box, take }
}
