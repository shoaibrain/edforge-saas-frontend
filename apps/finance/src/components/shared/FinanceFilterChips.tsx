/**
 * FinanceFilterChips — Inline chip-style filter pills for finance pages.
 */

export interface FinanceFilterChipsProps {
  options: Array<{ label: string; value: string }>
  value: string
  onChange: (value: string) => void
}

export function FinanceFilterChips({
  options,
  value,
  onChange,
}: FinanceFilterChipsProps) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {options.map((option) => {
        const isActive = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={
              'transition-colors text-2xs font-medium px-3 py-1 rounded-md border cursor-pointer ' +
              (isActive
                ? 'bg-[rgb(var(--crayon-teal-soft))] border-[rgb(var(--crayon-teal)/0.45)] text-[rgb(var(--crayon-teal-ink))]'
                : 'bg-transparent border-[rgb(var(--border-primary)/0.35)] text-[rgb(var(--text-secondary))]')
            }
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
