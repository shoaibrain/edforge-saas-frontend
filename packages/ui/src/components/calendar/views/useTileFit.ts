import { useLayoutEffect, useRef } from 'react'

const show = (el: HTMLElement, on: boolean) => {
  el.hidden = !on
}

function linesOf(el: HTMLElement): { count: number; height: number } {
  el.style.setProperty('-webkit-line-clamp', 'none')
  const height = parseFloat(getComputedStyle(el).lineHeight) || 15
  return { count: Math.max(1, Math.round(el.scrollHeight / height)), height }
}

const tooWide = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1

/** `scrollWidth` rounds, and half a pixel is enough to cut the last letter, so a title's own words are measured too. */
const cutShort = (title: HTMLElement, words: HTMLElement) => tooWide(title) || words.getBoundingClientRect().right > title.getBoundingClientRect().right + 0.1

/**
 * Every word on a tile shows whole. The title takes the lines it needs and
 * gives way to its short form when the full one cannot fit; a line below it
 * shows whole or not at all, dropping the place before the time. Only a title
 * whose short form still cannot fit is cut; the quick look always has it whole.
 */
export function fitTile(tile: HTMLElement, height: number): void {
  const title = tile.querySelector<HTMLElement>('[data-fit="title"]')
  if (!title) return
  const full = title.querySelector<HTMLElement>('[data-fit="full"]')
  const short = title.querySelector<HTMLElement>('[data-fit="short"]')
  const lines = [...tile.querySelectorAll<HTMLElement>('[data-fit="line"]')]
  const places = lines.map((line) => line.querySelector<HTMLElement>('[data-fit="place"]'))
  if (full) show(full, true)
  if (short) show(short, false)
  lines.forEach((line) => show(line, true))
  places.forEach((place) => place && show(place, true))

  const box = getComputedStyle(tile)
  let room = height - (parseFloat(box.paddingTop) || 0) - (parseFloat(box.paddingBottom) || 0)
  let words = linesOf(title)
  const most = Math.max(1, Math.floor((room + 1) / words.height))
  if (full && short && (words.count > most || cutShort(title, full))) {
    show(full, false)
    show(short, true)
    words = linesOf(title)
  }
  const drawn = Math.min(words.count, most)
  title.style.setProperty('-webkit-line-clamp', words.count > most ? String(drawn) : 'none')
  room -= drawn * words.height

  for (const [i, line] of lines.entries()) {
    let size = linesOf(line)
    const over = () => size.count * size.height > room - 1 || tooWide(line)
    const place = places[i]
    if (over() && place) {
      show(place, false)
      size = linesOf(line)
    }
    if (over()) {
      for (const rest of lines.slice(i)) show(rest, false)
      return
    }
    room -= size.count * size.height + 1
  }
}

/** Fits a tile's words to `height`, again when its width, its words or the fonts change. */
export function useTileFit<E extends HTMLElement>(height: number, words: string) {
  const ref = useRef<E>(null)
  useLayoutEffect(() => {
    const tile = ref.current
    if (!tile) return
    const fit = () => fitTile(tile, height)
    fit()
    let live = true
    void document.fonts?.ready.then(() => live && fit())
    let width = tile.clientWidth
    const watch =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (tile.clientWidth === width) return
            width = tile.clientWidth
            fit()
          })
    watch?.observe(tile)
    return () => {
      live = false
      watch?.disconnect()
    }
  }, [height, words])
  return ref
}
