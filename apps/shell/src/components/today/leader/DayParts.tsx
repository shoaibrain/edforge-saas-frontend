/**
 * Parts of the leader's Today that other leader screens reuse (the Schools hub
 * draws the same lead and need rows). Their kit rules live in leader-day.css
 * under `.ldy`, so a screen that uses them renders inside `<div className="ldy">`
 * (with `data-phone` on a phone).
 */
import type { MouseEvent, ReactNode } from 'react'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { minutesOf } from '../../../lib/teacher-day'
import { useGo, useNum, useWholeMoney } from '../../home/phone/hooks'
import './leader-day.css'

export type Area = 'academics' | 'finance' | 'people' | 'tint'
function areaStyle(area: Area) {
  return area === 'tint'
    ? { background: 'rgb(var(--tint-soft))', color: 'rgb(var(--tint-ink))' }
    : { background: `rgb(var(--area-${area}-soft))`, color: `rgb(var(--area-${area}-ink))` }
}

/** A link that routes inside the app. */
export function Go({ href, className, children, label, style }: { href: string; className?: string; children: ReactNode; label?: string; style?: React.CSSProperties }) {
  const go = useGo()
  const onClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    go(href)()
  }
  return (
    <a href={href} className={className} onClick={onClick} aria-label={label} style={style}>
      {children}
    </a>
  )
}

export const Chev = () => <ChevronRight aria-hidden="true" className="chev" strokeWidth={2} />

/** The day's lead: how many students are in, then money, staff and classes (kit `.dy-lead`). */
export function Lead({ persona, now, students, collected, staff, classes }: {
  persona: 'admin' | 'principal'
  now: string
  students: { marked: number; enrolled: number; absent?: number } | null
  collected: number | null
  staff: { in: number; total: number } | null
  classes: number
}) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const money = useWholeMoney()
  const morning = minutesOf(now) < 12 * 60
  const head = !students || students.marked === 0
    ? t('leaderDay.noneMarked')
    : students.marked >= students.enrolled && !students.absent
      ? t('leaderDay.allMarked', { total: num(students.enrolled) })
      : t('leaderDay.studentsIn', { in: num(students.marked - (students.absent ?? 0)), total: num(students.enrolled) })
  const parts: ReactNode[] = []
  if (persona === 'admin' && collected !== null) parts.push(<><b>{money(collected)}</b> {t('leaderDay.collectedWeek')}</>)
  if (staff) parts.push(<><b>{t('leaderDay.staffIn', { in: num(staff.in), total: num(staff.total) })}</b> {t('leaderDay.staffInTail')}</>)
  if (classes > 0) parts.push(<><b>{num(classes)}</b> {t('leaderDay.classesTail', { count: classes })}</>)
  return (
    <section className="dy-lead" aria-labelledby="dy-h">
      <p className="dy-ey">{t(morning ? 'leaderDay.eyebrow.morning' : 'leaderDay.eyebrow.day')}</p>
      <h2 id="dy-h">{head}</h2>
      {parts.length > 0 && (
        <p className="dy-fig">
          {parts.map((part, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              {part}
            </span>
          ))}
        </p>
      )}
    </section>
  )
}

export interface NeedEntry {
  key: string
  look: { area: Area; icon: LucideIcon }
  text: ReactNode
  plain: string
  sub?: string
  tone?: 'warning'
  action: string
  href: string
}

/** A titled card of rows that wait on someone, each with its tile, words and one action (kit `.tl.needs`). */
export function NeedList({ id, title, entries, phone }: { id: string; title: string; entries: NeedEntry[]; phone: boolean }) {
  if (entries.length === 0) return null
  return (
    <section aria-labelledby={id} className="tl needs">
      <div className="tl-h">
        <h2 id={id}>{title}</h2>
      </div>
      <div className="card">
        {entries.map((e) => {
          const tile = (
            <span className="ntile" style={areaStyle(e.look.area)} aria-hidden="true">
              <e.look.icon strokeWidth={2} />
            </span>
          )
          const words = (
            <span className="ntx">
              <b>{e.text}</b>
              {e.sub && <span className={e.tone}>{e.sub}</span>}
            </span>
          )
          return phone ? (
            <Go key={e.key} href={e.href} className="nrow" label={`${e.plain}. ${e.action}`}>
              {tile}
              {words}
              <Chev />
            </Go>
          ) : (
            <div key={e.key} className="nrow">
              {tile}
              {words}
              <Go href={e.href} className="tonal">
                {e.action}
              </Go>
            </div>
          )
        })}
      </div>
    </section>
  )
}
