/**
 * The pages you came through (design 2.0.2, app/walk.js `cameThrough`):
 * holding Back lists them. Oldest first, each once; reaching Today starts
 * over, and coming back to a page already listed drops what came after it.
 * A page is named by its heading, as its large title says it.
 */
import { useEffect } from 'react'

export interface TrailPage {
  href: string
  label: string
}

const KEEP = 6

let list: TrailPage[] = []
let here: TrailPage | null = null

function hrefPath(href: string): string {
  return href.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
}

/** Leave the page on screen for `next`: it joins the trail unless it is Today, which starts the trail over. */
function leave(today: string | null) {
  if (!here?.label) return
  const page = here
  if (today && hrefPath(page.href) === hrefPath(today)) {
    list = []
    return
  }
  const again = list.findIndex((p) => p.href === page.href)
  if (again >= 0) list = list.slice(0, again)
  list = [...list, page].slice(-20)
}

/** The pages before this one, oldest first, at most six. */
export function pageTrail(): TrailPage[] {
  return list.filter((p) => p.href !== here?.href).slice(-KEEP)
}

/** A new page is on screen. Exposed for tests; the shell calls it through usePageTrail. */
export function visitPage(href: string, today: string | null): void {
  if (here?.href === href) return
  leave(today)
  here = { href, label: '' }
}

/** The page on screen has named itself. */
export function namePage(href: string, label: string): void {
  if (here?.href === href) here = { href, label }
}

export function resetPageTrail(): void {
  list = []
  here = null
}

function headingOf(root: ParentNode): string {
  return root.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

/** Follows the route and each page's heading, so a later Back can list where you came from. */
export function usePageTrail(href: string, today: string | null): void {
  useEffect(() => {
    visitPage(href, today)
    const main = document.getElementById('main-content') ?? document.body
    const read = () => {
      const label = headingOf(main)
      if (label) namePage(href, label)
    }
    read()
    const watch = new MutationObserver(read)
    watch.observe(main, { childList: true, subtree: true, characterData: true })
    return () => watch.disconnect()
  }, [href, today])
}

export interface BackRow {
  label: string
  /** Today, the first row. */
  today?: boolean
  /** Where Back goes: the last row, nearest your thumb. */
  back?: boolean
  href?: string
}

/**
 * Hold Back (kit `openTrail`): Today at the top when the role has it, the
 * pages you came through, and the page Back opens at the bottom, nearest your
 * thumb; each name once.
 */
export function goBackRows(trail: TrailPage[], backLabel: string, todayLabel: string, hasToday: boolean): BackRow[] {
  const rows: BackRow[] = []
  if (hasToday) rows.push({ label: todayLabel, today: true })
  for (const page of trail) {
    if (page.label !== todayLabel && page.label !== backLabel) rows.push({ label: page.label, href: page.href })
  }
  if (backLabel !== todayLabel) rows.push({ label: backLabel, back: true })
  else if (rows.length > 1) rows.pop()
  const seen = new Set<string>()
  return rows.filter((r) => (seen.has(r.label) ? false : (seen.add(r.label), true)))
}
