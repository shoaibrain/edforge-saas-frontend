/**
 * Search kit golden page (rulebook 5.15): the organization admin's search at
 * Alder Ridge School as the approved screen draws it before typing, typed
 * ("eth"), picked (Ethan Carter) and with nothing found. The results are the
 * screen's fixture: the kit draws, the page decides what matches.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { BookOpen, CalendarCheck, FileText, GraduationCap, Receipt, UserPlus, Users } from 'lucide-react'
import {
  Avatar,
  JobChip,
  SearchField,
  SearchJobs,
  SearchMore,
  SearchNone,
  SearchOption,
  SearchRecent,
  SearchRecentChip,
  SearchResults,
  SearchSection,
  SearchSurface,
  highlight,
  useIsPhone,
  selectedIndex,
  useSearchList,
} from '@edforge/ui'

interface Row {
  id: string
  section: string
  title: string
  sub: string
  warning?: boolean
  face?: string
  glyph?: ReactNode
  say?: string
  next?: string
}

const BEFORE: Row[] = [
  { id: 'go-academics', section: 'Go to', title: 'Academics', sub: 'Students, classes and exams', glyph: <GraduationCap /> },
  { id: 'need-leave', section: 'Needs you', title: '8 leave requests are waiting', sub: '3 staff and 5 students', glyph: <CalendarCheck /> },
  { id: 'need-roll', section: 'Needs you', title: '2 classes haven’t taken attendance', sub: 'Grade 9 B and Grade 7 A', glyph: <Users /> },
  { id: 'need-late', section: 'Needs you', title: '24 invoices are late', sub: 'Finance · $143,280', glyph: <FileText /> },
]

const TYPED: Record<string, { rows: Row[]; more?: Record<string, string> }> = {
  eth: {
    rows: [
      { id: 'st-ec', section: 'Students', title: 'Ethan Carter', sub: 'Grade 8 B', face: 'Ethan Carter', say: 'Owes $4,500, 11 days late. Mother: Sarah Carter.', next: 'Take payment' },
      { id: 'st-es', section: 'Students', title: 'Ethan Sullivan', sub: 'Grade 11 B', face: 'Ethan Sullivan' },
      { id: 'st-bc', section: 'Students', title: 'Bethany Cooper', sub: 'Grade 8 A · absent today', face: 'Bethany Cooper' },
      { id: 'sf-bs', section: 'Staff', title: 'Bethany Shaw', sub: 'Kindergarten teacher', face: 'Bethany Shaw' },
      { id: 'in-ec', section: 'Invoices', title: 'Ethan Carter, January tuition', sub: '$4,500 · 11 days late · INV-2026-0412', warning: true, glyph: <FileText /> },
    ],
    more: { Students: 'Show all 5 students' },
  },
}

export default function SearchGolden() {
  const sheet = useIsPhone()
  const [open, setOpen] = useState(true)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const q = query.trim().toLowerCase()
  const found = q ? TYPED[q] : undefined
  const rows = useMemo(() => (q ? found?.rows ?? [] : BEFORE), [q, found])
  const openAt = rows.findIndex((r) => r.id === picked && !!r.say)
  const list = useSearchList(rows.length, (i) => setPicked(rows[i]?.id ?? null), query)
  const type = (text: string) => {
    setQuery(text)
    setPicked(null)
  }

  if (!open) {
    return (
      <button type="button" className="ef-sbtn" onClick={() => setOpen(true)}>
        Search
      </button>
    )
  }

  let section = ''
  const body: ReactNode[] = []
  rows.forEach((r, i) => {
    if (r.section !== section) {
      if (section && found?.more?.[section]) body.push(<SearchMore key={`more-${section}`} href="#show-all">{found.more[section]}</SearchMore>)
      section = r.section
      body.push(<SearchSection key={`sec-${section}`} title={section} />)
    }
    body.push(
      <SearchOption
        key={r.id}
        id={`k-${r.id}`}
        round={!!r.face}
        lead={r.face ? <Avatar name={r.face} size="sm" className="h-full w-full" /> : r.glyph}
        title={q ? highlight(r.title, q) : r.title}
        sub={r.sub}
        subTone={r.warning ? 'warning' : undefined}
        personal={!!r.face}
        active={list.active === i}
        open={picked === r.id && !!r.say}
        selected={selectedIndex(list.active, openAt) === i}
        say={r.say}
        actions={
          r.next && (
            <>
              <button type="button" className="ef-sbtn filled">{r.next}</button>
              <button type="button" className="ef-sbtn">Open</button>
            </>
          )
        }
        onPick={() => setPicked(r.id)}
        onHover={() => list.setActive(i)}
      />,
    )
    if (!q && r.id === 'go-academics') {
      body.push(
        <SearchJobs key="jobs">
          <JobChip href="#admit" icon={<UserPlus aria-hidden="true" />}>Admit a student</JobChip>
          <JobChip href="#bill" icon={<Receipt aria-hidden="true" />}>Bill students</JobChip>
          <JobChip href="#leave" icon={<CalendarCheck aria-hidden="true" />}>Approve leave</JobChip>
        </SearchJobs>,
      )
    }
  })
  if (!q) {
    body.push(<SearchSection key="sec-recent" title="Recently opened" />)
    body.push(
      <SearchRecent key="recent">
        <SearchRecentChip href="#ethan" lead={<Avatar name="Ethan Carter" size="xs" />}>Ethan Carter</SearchRecentChip>
        <SearchRecentChip href="#susanna" lead={<Avatar name="Susanna Rivera" size="xs" />}>Susanna Rivera</SearchRecentChip>
        <SearchRecentChip href="#9b" lead={<BookOpen aria-hidden="true" />}>Grade 9 B</SearchRecentChip>
        <SearchRecentChip href="#dylan" lead={<Receipt aria-hidden="true" />}>Dylan’s January tuition</SearchRecentChip>
      </SearchRecent>,
    )
  }

  return (
    <SearchSurface sheet={sheet} onClose={() => setOpen(false)}>
      <SearchField
        query={query}
        onQuery={type}
        hint="Try a name"
        listId="k-res"
        activeId={rows[list.active] ? `k-${rows[list.active]!.id}` : undefined}
        onKeyDown={list.onKeyDown}
        onCancel={sheet ? () => setOpen(false) : undefined}
        sheet={sheet}
      />
      <SearchResults id="k-res" status={q && rows.length ? `${rows.length + (found?.more ? 2 : 0)} results` : undefined}>
        {q && rows.length === 0 ? (
          <SearchNone line={`Nothing called “${query.trim()}”.`} hint="Check the spelling, or try a phone number or a class like 8B." />
        ) : (
          body
        )}
      </SearchResults>
    </SearchSurface>
  )
}
