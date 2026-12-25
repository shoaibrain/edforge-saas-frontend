/**
 * A name cut with "…" can be read by pointing at it: the element gets its full
 * text as its title while it is cut. Tables, cards and lists all clip the same
 * way, so this is done once for the page.
 */
const ours = new WeakSet<HTMLElement>()

function onPointerOver(event: Event) {
  let el = event.target instanceof HTMLElement ? event.target : null
  // The pointer may land on a mark or an icon inside the clipped line.
  for (let depth = 0; el && depth < 3; depth += 1, el = el.parentElement) {
    if (ours.has(el)) {
      ours.delete(el)
      el.removeAttribute('title')
    }
    if (getComputedStyle(el).textOverflow !== 'ellipsis') continue
    const text = el.textContent?.trim()
    if (text && el.scrollWidth > el.clientWidth && !el.closest('[title]')) {
      el.title = text
      ours.add(el)
    }
    return
  }
}

export function installCutTextTitles(doc: Document = document): () => void {
  doc.addEventListener('pointerover', onPointerOver, { passive: true })
  return () => doc.removeEventListener('pointerover', onPointerOver)
}
