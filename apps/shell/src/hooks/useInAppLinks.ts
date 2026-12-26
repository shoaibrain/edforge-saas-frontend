import { useEffect } from 'react'

/** A path this app routes: not another origin, a server path or a file. */
function inApp(a: HTMLAnchorElement): string | null {
  const href = a.getAttribute('href')
  if (!href || !href.startsWith('/') || href.startsWith('//')) return null
  if (a.hasAttribute('download') || (a.target && a.target !== '_self')) return null
  if (/^\/(api|auth)(\/|$)/.test(href) || /\.[a-z0-9]+$/i.test(href.split(/[?#]/)[0])) return null
  return href
}

/**
 * The shared kits draw plain links, which would load the whole app again. This
 * hands a plain click (or Enter) on one to the router; a new tab still works.
 */
export function useInAppLinks(go: (href: string) => void) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target instanceof Element ? e.target.closest('a') : null
      const href = a && inApp(a)
      if (!href) return
      e.preventDefault()
      go(href)
    }
    // On document, so the link's own handlers have run first.
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [go])
}
