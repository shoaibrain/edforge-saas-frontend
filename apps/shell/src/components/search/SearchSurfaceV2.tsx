/**
 * The v2 search (approved search__search, rulebook 5.15), on the Search kit:
 * one search for the whole app. Before typing: the place that gave way in the
 * dock, your usual jobs, Needs you and Recently opened. Typing groups rows in
 * everyday words, three a group, and the picked row opens in place with its
 * one sentence and next step. A list page starts it "In invoices"; a record
 * page "For Ethan Carter".
 *
 * What may be found is the index's (useSearchIndex: places, settings and
 * things to do through the sidebar's ABAC rule) plus the school's records
 * (useSchoolRecords: only lists this person may open, only for staff here).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { FileText, Presentation, ReceiptText } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, JobChip, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { SearchBusy, SearchField, SearchJobs, SearchMore, SearchNone, SearchOption, SearchRecent, SearchRecentChip, SearchResults, SearchSection, SearchSurface, selectedIndex, useSearchList, highlight } from '@edforge/ui/components/page-kit/search/index'
import { v2Role } from '../../config/nav-v2'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import { useSearchIndex } from './entries'
import { understand } from './entries/understand'
import type { RecordKind, SearchHit } from './entries/types'
import { closeSearch, releaseKeyboardPrimer, useSearchStore } from './search-store'
import { useNeedsYou } from './useNeedsYou'
import { useSchoolRecords } from './useSchoolRecords'

const LIST_ID = 'search-results'
const ORDER: readonly SearchHit['kind'][] = ['student', 'contact', 'staff', 'section', 'invoice', 'action', 'page', 'setting']
const RECORDS = new Set<SearchHit['kind']>(['student', 'contact', 'staff', 'section', 'invoice'])
/** The list page a kind's "Show all" opens, with the query. */
const LIST_PAGE: Partial<Record<RecordKind, string>> = { student: '/academics/students', staff: '/people/staff', invoice: '/finance/invoices' }

/** Records are read 150ms after typing stops; places and things to do answer on the first key. */
function useSettled(value: string, ms = 150): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return value === '' ? '' : settled
}

/** A slow read says so after a moment, never on a quick one. */
function useSlow(busy: boolean, ms = 400): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy) {
      setSlow(false)
      return
    }
    const id = window.setTimeout(() => setSlow(true), ms)
    return () => window.clearTimeout(id)
  }, [busy, ms])
  return slow
}

interface Group {
  id: string
  title: string
  hits: SearchHit[]
  more?: { label: string; href: string }
}

function lead(hit: SearchHit): ReactNode {
  if (hit.person) return <Avatar name={hit.title} src={hit.person.picture} size="sm" className="h-full w-full" />
  // A row with no face and no icon of its own takes a neutral one for its kind.
  const Icon = hit.icon ?? (hit.kind === 'invoice' ? ReceiptText : hit.kind === 'section' ? Presentation : FileText)
  return <Icon aria-hidden="true" />
}

export function SearchSurfaceV2() {
  const { t, i18n } = useTranslation('nav')
  const open = useSearchStore((s) => s.open)
  const published = useSearchStore((s) => s.published)
  const navigate = useNavigate()
  const sheet = useIsPhone()
  const online = useOnlineStatus()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  const index = useSearchIndex()

  const [query, setQuery] = useState('')
  const [everywhere, setEverywhere] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [asked, setAsked] = useState<{ query: string; text: string } | null>(null)
  useEffect(() => {
    if (open) {
      // A list's "Search the whole school" opens with its words.
      const { seed } = useSearchStore.getState()
      if (seed) {
        setQuery(seed)
        setEverywhere(true)
      }
      window.requestAnimationFrame(releaseKeyboardPrimer)
    } else {
      setQuery('')
      setEverywhere(false)
      setPicked(null)
    }
  }, [open])

  const recordScope = !everywhere && published?.kind === 'record' ? published : null
  const listScope = !everywhere && !recordScope ? index.scope : null
  const token = recordScope ? t('search.forRecord', { name: recordScope.label }) : listScope?.label

  const settled = useSettled(query)
  const about = useMemo(() => understand(settled), [settled])
  const again = asked?.query === settled ? asked.text : null
  const records = useSchoolRecords(about, open && online, again)
  const found = useMemo(() => index.find(settled, { matched: records.matched, loose: records.loose }), [index, settled, records.matched, records.loose])
  // Nothing came back: ask the server once more with find's looser text, never past that.
  useEffect(() => {
    if (settled && settled === query && !records.loading && !again && found.askAgain && found.hits.length === 0) setAsked({ query: settled, text: found.askAgain })
  }, [settled, query, records.loading, found.askAgain, found.hits.length, again])

  const { needs, jobs: waitingJobs } = useNeedsYou(role, open && !recordScope)
  const usual = useMemo(() => [...index.jobs, ...waitingJobs].slice(0, 3), [index.jobs, waitingJobs])
  const q = query.trim()
  const num = useCallback((n: number) => new Intl.NumberFormat(i18n.language === 'ne' ? 'ne-NP' : 'en-US').format(n), [i18n.language])

  const groups = useMemo<Group[]>(() => {
    if (!q) {
      const out: Group[] = []
      if (recordScope) {
        const jobs = (recordScope.jobs ?? []).map((j): SearchHit => ({ key: `job:${j.id}`, kind: 'action', title: j.label, detail: j.detail, href: j.href, icon: j.icon }))
        if (jobs.length) out.push({ id: 'record', title: recordScope.label, hits: jobs })
        return out
      }
      if (index.first) out.push({ id: 'first', title: t('search.group.page'), hits: [index.first] })
      if (needs.length) out.push({ id: 'needs', title: t('search.group.needs'), hits: needs })
      return out
    }
    const shown = listScope ? found.hits.filter((h) => h.kind === listScope.source) : found.hits
    const byKind = new Map<SearchHit['kind'], SearchHit[]>()
    for (const h of shown) byKind.set(h.kind, [...(byKind.get(h.kind) ?? []), h])
    const out: Group[] = []
    for (const kind of ORDER) {
      const hits = byKind.get(kind)
      if (!hits?.length) continue
      const title =
        about.kind === 'pay' && kind === 'student' ? t('search.group.pay')
          : about.kind === 'invoice' && kind === 'invoice' ? t('search.group.invoiceNumber', { number: about.term })
            : about.kind === 'class' && kind === 'student' ? t('search.studentsIn', { name: about.term })
              : t(`search.group.${kind}`)
      const page = LIST_PAGE[kind as RecordKind]
      const read = records.matched.filter((h) => h.kind === kind).length
      const open = records.more.has(kind as RecordKind)
      const more = page && (open || read > hits.length)
        ? {
            label: open
              ? t('search.showAll', { what: t(`search.source.${kind}`) })
              : t('search.showAllCount', { n: num(read), what: t(`search.source.${kind}`) }),
            href: `${page}?q=${encodeURIComponent(about.term)}`,
          }
        : undefined
      out.push({ id: kind, title, hits, more })
    }
    if (found.recent.length && !listScope) out.push({ id: 'recent', title: t('search.group.recent'), hits: found.recent })
    return out
  }, [q, recordScope, index.first, needs, listScope, found, about, records.more, records.matched, num, t])

  const rows = useMemo(() => groups.flatMap((g) => g.hits), [groups])
  const go = (hit: SearchHit, href = hit.href) => {
    if (RECORDS.has(hit.kind)) index.remember(hit)
    closeSearch()
    const [to, query] = href.split('?')
    void navigate({ to: to as never, search: (query ? Object.fromEntries(new URLSearchParams(query)) : undefined) as never })
  }
  const pick = (hit: SearchHit) => {
    if (hit.say) setPicked(picked === hit.key ? null : hit.key)
    else go(hit)
  }
  const list = useSearchList(rows.length, (i) => rows[i] && pick(rows[i]!), query, { first: query !== '' })
  const openAt = rows.findIndex((r) => r.key === picked)

  const busy = q.length >= 2 && online && records.searched.length > 0 && (settled !== query || records.loading)
  const slow = useSlow(busy)
  const sources = useMemo(() => {
    const names = records.searched.flatMap((g) => (g === 'students' ? ['student'] : g === 'contacts' ? ['contact'] : g === 'staff' ? ['staff'] : g === 'invoices' ? ['invoice'] : [])).map((k) => t(`search.source.${k}`))
    try {
      return new Intl.ListFormat(i18n.language === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(names)
    } catch {
      return names.join(', ')
    }
  }, [records.searched, t, i18n.language])

  if (!open) return null

  const count = q && rows.length > 0
    ? listScope
      ? t('search.countIn', { count: rows.length, n: num(rows.length), what: t(`search.source.${listScope.source}`) })
      : t('search.count', { count: rows.length, n: num(rows.length) })
    : undefined
  const offline = q.length >= 2 && !online && records.searched.length === 0
  const nothing = q && !busy && rows.length === 0 && !records.failed && !records.off && !offline

  return (
    <SearchSurface sheet={sheet} onClose={closeSearch} label={t('search.title')}>
      <SearchField
        query={query}
        onQuery={(text) => {
          setQuery(text)
          setPicked(null)
        }}
        hint={t('search.try', { example: t('search.examples.name') })}
        label={t('search.fieldLabel')}
        token={token}
        onClearToken={token ? () => setEverywhere(true) : undefined}
        clearTokenLabel={t('search.clearScope')}
        listId={LIST_ID}
        activeId={rows[list.active] ? `k-${rows[list.active]!.key}` : undefined}
        onKeyDown={list.onKeyDown}
        onCancel={sheet ? closeSearch : undefined}
        cancelLabel={t('search.cancel')}
        sheet={sheet}
      />
      <SearchResults id={LIST_ID} label={t('search.results')} status={count}>
        {q && found.didYouMean && <SearchNone line={t('search.didYouMean', { name: found.didYouMean })} />}
        {groups.map((g) => (
          <GroupRows key={g.id} group={g}>
            {g.hits.map((hit) => {
              const i = rows.indexOf(hit)
              const isOpen = picked === hit.key && !!hit.say
              return (
                <SearchOption
                  key={hit.key}
                  id={`k-${hit.key}`}
                  round={!!hit.person}
                  personal={!!hit.person}
                  lead={lead(hit)}
                  title={q ? highlight(hit.title, about.term) : hit.title}
                  sub={hit.detail}
                  subTone={hit.tone}
                  active={list.active === i}
                  open={isOpen}
                  selected={selectedIndex(list.active, openAt) === i}
                  say={hit.say}
                  actions={isOpen && (
                    <>
                      {hit.next && <button type="button" className="ef-sbtn filled" onClick={() => go(hit, hit.next!.href)}>{hit.next.label}</button>}
                      <button type="button" className="ef-sbtn" onClick={() => go(hit)}>{t('search.open')}</button>
                    </>
                  )}
                  onPick={() => pick(hit)}
                  onHover={() => list.setActive(i)}
                />
              )
            })}
            {g.id === 'first' && usual.length > 0 && <Jobs jobs={usual} label={t('search.jobs')} onGo={go} />}
          </GroupRows>
        ))}
        {!q && !recordScope && !index.first && usual.length > 0 && <Jobs jobs={usual} label={t('search.jobs')} onGo={go} />}
        {!q && !recordScope && index.recent.length > 0 && (
          <>
            <SearchSection title={t('search.group.recent')} />
            <SearchRecent>
              {index.recent.map((hit) => (
                <SearchRecentChip key={hit.key} href={hit.href} glyph={!hit.person} onSelect={() => go(hit)}
                  lead={hit.person ? <Avatar name={hit.title} src={hit.person.picture} size="xs" /> : hit.kind === 'section' ? <Presentation aria-hidden="true" /> : <FileText aria-hidden="true" />}>
                  {hit.title}
                </SearchRecentChip>
              ))}
            </SearchRecent>
          </>
        )}
        {q && listScope && <SearchMore onSelect={() => setEverywhere(true)}>{t('search.everywhere', { query: q })}</SearchMore>}
        {slow && <SearchBusy>{t('search.searching', { sources })}</SearchBusy>}
        {q && records.failed && !busy && (
          <div role="alert">
            <SearchNone line={t('search.failed')} hint={<>{t('search.failedHelp')} <button type="button" className="tlink" onClick={records.retry}>{t('search.retry')}</button></>} />
          </div>
        )}
        {offline && (
          <div role="status">
            <SearchNone line={t('search.offline')} hint={t('search.offlineHelp')} />
          </div>
        )}
        {nothing && found.notYours === 'setting' && (
          <div role="status">
            <SearchNone line={t('search.settingsNone', { query: q })} hint={t('search.settingsNoneHelp')} />
          </div>
        )}
        {nothing && found.notYours !== 'setting' && (
          <div role="status">
            <SearchNone line={t('search.none', { query: q })} hint={user && records.searched.length > 0 ? t('search.noneHelpV2') : t('search.noneHelpPortal')} />
          </div>
        )}
      </SearchResults>
    </SearchSurface>
  )
}

function GroupRows({ group, children }: { group: Group; children: ReactNode }) {
  return (
    <>
      <SearchSection title={group.title} />
      {children}
      {group.more && <SearchMore href={group.more.href}>{group.more.label}</SearchMore>}
    </>
  )
}

function Jobs({ jobs, label, onGo }: { jobs: SearchHit[]; label: string; onGo: (hit: SearchHit) => void }) {
  return (
    <SearchJobs label={label}>
      {jobs.map((job) => {
        const Icon = job.icon
        return (
          <JobChip key={job.key} href={job.href} icon={Icon ? <Icon aria-hidden="true" /> : null} onSelect={() => onGo(job)}>
            {job.title}
          </JobChip>
        )
      })}
    </SearchJobs>
  )
}
