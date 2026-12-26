import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@edforge/ui'
import { searchStudents } from '@edforge/finance-services'
import { useRuleWords } from './rule-words'
import { keepRowsAcrossTerms } from '@edforge/api-client/keep-while-searching'

const CHIP =
  'inline-flex h-8 max-w-full items-center gap-1.5 rounded-full bg-[rgb(var(--tint-soft))] pl-3 pr-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))]'
const RESULT =
  'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-primary))] px-3 py-2 text-left text-sm hover:border-[rgb(var(--border-primary)/0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-default disabled:opacity-60'

export interface StudentPickerProps {
  schoolId: string
  selected: string[]
  onChange: (ids: string[]) => void
  max: number
  label: string
  helperText?: string
  error?: string
  names?: Record<string, string>
}

export function StudentPicker({ schoolId, selected, onChange, max, label, helperText, error, names }: StudentPickerProps) {
  const w = useRuleWords()
  const k = (key: string, o?: Record<string, unknown>) => w.k(`form.${key}`, o)
  const [raw, setRaw] = useState('')
  const [query, setQuery] = useState('')
  const [localNames, setLocalNames] = useState<Record<string, string>>({})

  useEffect(() => {
    const id = setTimeout(() => setQuery(raw.trim()), 250)
    return () => clearTimeout(id)
  }, [raw])

  const enabled = query.length >= 2
  const queryKey = ['discount-rule-student-search', schoolId, query]
  const results = useQuery({
    queryKey,
    placeholderData: enabled ? keepRowsAcrossTerms(queryKey) : undefined,
    queryFn: () => searchStudents(schoolId, query, 20),
    enabled,
  })

  useEffect(() => {
    const rows = results.data ?? []
    if (rows.length === 0) return
    setLocalNames((prev) => {
      let changed = false
      const next = { ...prev }
      for (const r of rows) {
        if (next[r.studentId] !== r.fullName) {
          next[r.studentId] = r.fullName
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [results.data])

  const nameOf = useMemo(() => {
    return (id: string) => names?.[id] ?? localNames[id] ?? id.slice(0, 8)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names, localNames])

  const atMax = selected.length >= max
  const add = (id: string) => {
    if (selected.includes(id) || atMax) return
    onChange([...selected, id])
  }
  const remove = (id: string) => onChange(selected.filter((x) => x !== id))

  const rows = results.data ?? []
  const showNoMatches = enabled && !results.isPending && !results.isPlaceholderData && !results.isError && rows.length === 0

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="discount-rule-student-search" className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {label}
        </label>
        <input
          // allow-native-form-control: the line predates this change; only the search behind it changed
          id="discount-rule-student-search"
          type="search"
          value={raw}
          maxLength={100}
          onChange={(e) => setRaw(e.target.value)}
          className="h-10 w-full rounded-lg border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] px-3 text-sm text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        />
        {helperText && <p className="text-sm text-[rgb(var(--text-tertiary))]">{helperText}</p>}
      </div>

      <div className="flex flex-wrap gap-1.5" aria-live="polite">
        {selected.map((id) => {
          const name = nameOf(id)
          return (
            <span key={id} className={CHIP}>
              <span className="truncate">{name}</span>
              <button
                type="button"
                aria-label={k('remove', { name })}
                onClick={() => remove(id)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint)/0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
              >
                <span aria-hidden="true">×</span>
              </button>
            </span>
          )
        })}
      </div>
      <p className="text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]">{k('studentsCount', { count: selected.length })}</p>

      {enabled && (
        <div className="flex flex-col gap-1.5" role="listbox" aria-label={k('students')}>
          {results.isPending && <p className="text-sm text-[rgb(var(--text-tertiary))]">{k('studentsSearch')}</p>}
          {results.isError && (
            <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
              {k('studentsHelp')}
            </p>
          )}
          {showNoMatches && <p className="text-sm text-[rgb(var(--text-tertiary))]">{k('noMatches')}</p>}
          {rows.map((r) => {
            const isSelected = selected.includes(r.studentId)
            const disabled = isSelected || atMax
            return (
              <button
                key={r.studentId}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={disabled}
                onClick={() => add(r.studentId)}
                className={cn(RESULT, isSelected && 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft)/0.4)]')}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{r.fullName}</span>
                  <span className="flex gap-2 text-xs text-[rgb(var(--text-tertiary))]">
                    {r.studentNumber && <span className="tabular-nums">{r.studentNumber}</span>}
                    {r.currentGradeLevel && <span>{r.currentGradeLevel}</span>}
                  </span>
                </span>
                {isSelected && (
                  <span aria-hidden="true" className="text-sm font-bold text-[rgb(var(--tint-ink))]">
                    ✓
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
          {error}
        </p>
      )}
    </div>
  )
}
