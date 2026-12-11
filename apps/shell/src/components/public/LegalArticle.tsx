/**
 * The reading sheet of a legal page: an "On this page" list and the
 * article. The list is a left column with the current section highlighted
 * on desktops, wrapping chips on tablets, and a collapsible list on phones.
 */

import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface LegalSection {
  id: string
  title: string
  /** Security rows: a crayon icon tile beside the section */
  icon?: { Icon: LucideIcon; tone: 'teal' | 'violet' | 'gold' | 'blue' | 'red' }
  body: ReactNode
}

type Band = 'phone' | 'tablet' | 'desktop'

function bandNow(): Band {
  if (typeof window === 'undefined' || !window.matchMedia) return 'desktop'
  if (window.matchMedia('(max-width: 599px)').matches) return 'phone'
  if (window.matchMedia('(max-width: 999px)').matches) return 'tablet'
  return 'desktop'
}

function useBand(): Band {
  const [band, setBand] = useState<Band>(bandNow)
  useEffect(() => {
    const queries = ['(max-width: 599px)', '(max-width: 999px)'].map((q) => window.matchMedia?.(q)).filter(Boolean) as MediaQueryList[]
    const onChange = () => setBand(bandNow())
    queries.forEach((q) => q.addEventListener('change', onChange))
    return () => queries.forEach((q) => q.removeEventListener('change', onChange))
  }, [])
  return band
}

/** The section nearest the top of the viewport. */
function useCurrentSection(ids: string[]): string | undefined {
  const [current, setCurrent] = useState<string | undefined>(ids[0])
  const key = ids.join(',')
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const visible = new Map<string, boolean>()
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => visible.set(entry.target.id, entry.isIntersecting))
        const first = key.split(',').find((id) => visible.get(id))
        if (first) setCurrent(first)
      },
      { rootMargin: '-15% 0px -60% 0px' },
    )
    key.split(',').forEach((id) => {
      const node = document.getElementById(id)
      if (node) observer.observe(node)
    })
    return () => observer.disconnect()
  }, [key])
  return current
}

export function LegalArticle({ intro, sections }: { intro?: ReactNode; sections: LegalSection[] }) {
  const band = useBand()
  const current = useCurrentSection(sections.map((s) => s.id))

  const jump = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id)
    if (!target) return
    event.preventDefault()
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    window.history.replaceState(window.history.state, '', `#${id}`)
    const heading = target.querySelector('h2')
    heading?.focus({ preventScroll: true })
  }

  const list = (
    <ul className="pl-toc-list">
      {sections.map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="pl-toc-link"
            aria-current={current === section.id ? 'location' : undefined}
            onClick={(event) => jump(event, section.id)}
          >
            {section.title}
          </a>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="pl-layout">
      <nav className="pl-toc" data-band={band} aria-label="On this page">
        {band === 'phone' ? (
          <details className="pl-toc-details">
            <summary>On this page</summary>
            {list}
          </details>
        ) : (
          <>
            <p className="pl-toc-label">On this page</p>
            {list}
          </>
        )}
      </nav>
      <article className="pl-article">
        {intro ? <p className="pl-intro">{intro}</p> : null}
        {sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className={section.icon ? 'pl-section pl-section--icon' : 'pl-section'}
          >
            {section.icon ? (
              <span className="pl-icon" data-tone={section.icon.tone}>
                <section.icon.Icon aria-hidden />
              </span>
            ) : null}
            <div className="pl-section-body">
              <h2 tabIndex={-1}>{section.title}</h2>
              {section.body}
            </div>
          </section>
        ))}
      </article>
    </div>
  )
}
