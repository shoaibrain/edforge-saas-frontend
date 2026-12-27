/**
 * Who to bill: one field of tokens for students, families and grades.
 * Typing searches students on the server and families and grades in what is
 * loaded (the school's families are read the first time the field is used,
 * not when the page opens); arrow keys and Enter pick, Backspace on an empty field drops the
 * last token. Quick add offers the whole school, the picked child's grade and
 * family.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search, X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'
import { useLoadSchoolFamilies, useSchoolFamilies, useSearchStudents } from '@edforge/finance-services'
import type { FamilyResponse } from '@edforge/types'
import { tokenKey, type WhoToken } from '../../../lib/finance'
import { useDebouncedValue } from '../generate-invoice/use-debounced'

/** The student search waits this long after the last key (S13-14). */
export const WHO_SEARCH_DEBOUNCE_MS = 300

export interface WhoFieldProps {
  schoolId: string
  tokens: readonly WhoToken[]
  onChange: (tokens: WhoToken[]) => void
  /** Left out where the field doesn't search families. */
  families?: readonly FamilyResponse[]
  grades: readonly { grade: string; count: number }[]
  gradeLabel: (grade: string) => string
  /** Offered under the field. */
  quick: readonly { token: WhoToken; label: string }[]
  /** The field's words when grades can't be picked (Take a payment). */
  placeholder?: string
  /** `search`: the review's search field (`.ef-search`), for the counter's first look on Payments. */
  look?: 'field' | 'search'
}

const TOKEN: Record<WhoToken['kind'], string> = {
  student: 'bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]',
  family: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  grade: 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]',
}

export function WhoField({ schoolId, tokens, onChange, families, grades, gradeLabel, quick, placeholder, look = 'field' }: WhoFieldProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.who.${key}`, o)
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const loadFamilies = useLoadSchoolFamilies()
  // The same cached read `families` comes from: a failed one must not pass for "no such family".
  const familyRead = useSchoolFamilies(schoolId)
  const familiesUnread = families !== undefined && familyRead.data === undefined && (familyRead.isError || familyRead.fetchStatus === 'paused')
  const used = useRef(false)
  const closing = useRef<number | undefined>(undefined)
  const stopClosing = () => window.clearTimeout(closing.current)
  useEffect(() => stopClosing, [])
  const openList = () => {
    stopClosing()
    setOpen(true)
    if (used.current) return
    used.current = true
    if (families) loadFamilies(schoolId)
  }
  const q = query.trim().toLowerCase()
  // The server matches one word, so it is asked for the first and the full name narrows what comes back.
  const words = q.split(/\s+/).filter(Boolean)
  // The server is asked once typing pauses, not on every key; a superseded read is cancelled.
  const wanted = q.length >= 2 ? (words[0] ?? '') : ''
  const term = useDebouncedValue(wanted, WHO_SEARCH_DEBOUNCE_MS)
  const students = useSearchStudents(schoolId, term)
  const picked = new Set(tokens.map(tokenKey))

  const options = useMemo<{ token: WhoToken; label: string; sub: string }[]>(() => {
    if (!q) return []
    const gradeOptions = grades
      .filter((g) => gradeLabel(g.grade).toLowerCase().includes(q) || g.grade.toLowerCase() === q)
      .map((g) => ({ token: { kind: 'grade', grade: g.grade, count: g.count } as WhoToken, label: gradeLabel(g.grade), sub: k('students', { count: g.count }) }))
    const familyOptions = (families ?? [])
      .filter((f) => f.name.toLowerCase().includes(q))
      .slice(0, 5)
      .map((f) => ({ token: { kind: 'family', familyId: f.id, name: f.name } as WhoToken, label: f.name, sub: k('family') }))
    const studentOptions = (students.data ?? []).filter((s) => words.every((w) => s.fullName.toLowerCase().includes(w) || (s.studentNumber ?? '').toLowerCase().includes(w))).slice(0, 8).map((s) => ({
      token: { kind: 'student', studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel, studentNumber: s.studentNumber } as WhoToken,
      label: s.fullName,
      sub: [gradeLabel(s.currentGradeLevel), s.studentNumber].filter(Boolean).join(' · '),
    }))
    return [...gradeOptions, ...familyOptions, ...studentOptions].filter((o) => !picked.has(tokenKey(o.token)))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- picked is derived from tokens
  }, [q, grades, families, students.data, tokens])

  const add = (token: WhoToken) => {
    if (!picked.has(tokenKey(token))) onChange([...tokens, token])
    setQuery('')
    setActive(0)
    input.current?.focus()
  }
  const remove = (key: string) => onChange(tokens.filter((t) => tokenKey(t) !== key))

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(options.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      const option = options[active]
      if (option) {
        e.preventDefault()
        add(option.token)
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    } else if (e.key === 'Backspace' && !query && tokens.length > 0) {
      remove(tokenKey(tokens[tokens.length - 1]!))
    }
  }

  const tokenText = (token: WhoToken) => (token.kind === 'student' ? token.name : token.kind === 'family' ? token.name : gradeLabel(token.grade))
  const tokenSub = (token: WhoToken) => (token.kind === 'student' ? (token.grade ? gradeLabel(token.grade) : '') : token.kind === 'grade' ? String(token.count) : k('family'))
  const showList = open && options.length > 0
  const studentsUnread = !!term && students.data === undefined && students.isError
  const showNone = !familiesUnread && !studentsUnread && open && q.length >= 2 && term === wanted && options.length === 0 && !students.isFetching

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <div
          className={cn(
            'flex flex-wrap items-center gap-2 focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))]',
            look === 'search'
              ? 'relative rounded-[var(--radius-md)] text-[rgb(var(--text-secondary))]'
              : 'min-h-14 rounded-2xl border-2 border-[rgb(var(--tint))] bg-[rgb(var(--background-primary))] px-3 py-2',
          )}
          onClick={() => input.current?.focus()}
        >
          {look === 'search' && <Search className="pointer-events-none absolute start-3 h-4.5 w-4.5" aria-hidden="true" />}
          {tokens.map((token) => {
            const key = tokenKey(token)
            return (
              <span key={key} className={cn('inline-flex h-9 items-center gap-2 rounded-full pl-3 pr-1.5 text-sm font-semibold', TOKEN[token.kind])}>
                {tokenText(token)}
                <span className="font-normal opacity-80">{tokenSub(token)}</span>
                <button type="button" aria-label={k('remove', { name: tokenText(token) })} onClick={() => remove(key)} className="grid h-6 w-6 place-items-center rounded-full hover:bg-[rgb(var(--background-primary)/0.6)]">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            )
          })}
          <PlainInput
            ref={input}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-activedescendant={showList ? `${listId}-${active}` : undefined}
            aria-label={placeholder ?? k('label')}
            value={query}
            placeholder={tokens.length ? k('more') : (placeholder ?? k('placeholder'))}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
              openList()
            }}
            onFocus={openList}
            onBlur={() => {
              stopClosing()
              closing.current = window.setTimeout(() => setOpen(false), 120)
            }}
            onKeyDown={onKeyDown}
            className={cn(
              'flex-1 appearance-none border-0 text-[rgb(var(--text-primary))] shadow-none outline-none ring-0 focus:border-0 focus:shadow-none focus:outline-none focus:ring-0',
              look === 'search' ? 'h-10 min-w-0 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] py-0 pe-3 ps-10 text-base placeholder:text-[rgb(var(--text-secondary))]' : 'h-9 min-w-48 bg-transparent p-0 text-base placeholder:text-[rgb(var(--text-tertiary))]',
            )}
          />
        </div>
        {showList && (
          <ul id={listId} role="listbox" aria-label={k('results')} className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1 shadow-popover">
            {options.map((o, i) => (
              <li
                key={tokenKey(o.token)}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault()
                  add(o.token)
                }}
                onMouseEnter={() => setActive(i)}
                className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm', i === active && 'bg-[rgb(var(--background-tertiary))]')}
              >
                <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', TOKEN[o.token.kind])}>{k(`kind.${o.token.kind}`)}</span>
                <span className="font-semibold text-[rgb(var(--text-primary))]">{o.label}</span>
                <span className={i === active ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-tertiary))]'}>{o.sub}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {familiesUnread && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 px-1 text-sm text-[rgb(var(--text-secondary))]">
          {k('familiesFailed')}
          <button type="button" className="min-h-11 font-semibold text-[rgb(var(--text-primary))] underline" onClick={() => void familyRead.refetch()}>{k('retry')}</button>
        </p>
      )}
      {studentsUnread && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 px-1 text-sm text-[rgb(var(--text-secondary))]">
          {t('loadFailed.students')}
          <button type="button" className="min-h-11 font-semibold text-[rgb(var(--text-primary))] underline" onClick={() => void students.refetch()}>{k('retry')}</button>
        </p>
      )}
      {showNone && (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-tertiary))]">
          {k('none', { query: query.trim() })}
        </p>
      )}
      {quick.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          <span>{k('quick')}</span>
          {quick.map((o) => (
            <button
              key={tokenKey(o.token)}
              type="button"
              onClick={() => add(o.token)}
              className="rounded-full border border-dashed border-[rgb(var(--border-primary))] px-3 py-1 font-semibold text-[rgb(var(--text-primary))] hover:border-[rgb(var(--tint))]"
            >
              + {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
