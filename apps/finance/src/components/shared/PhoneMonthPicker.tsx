/** The month under a phone list's title ("Mangsir 2083 ⌄"): tapping it opens the months in a picker. */
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { PickerSheet, type ChoiceOption } from '@edforge/ui'

export function PhoneMonthPicker({
  label,
  ariaLabel,
  title,
  options,
  value,
  onSelect,
}: {
  label: string
  ariaLabel: string
  title: string
  options: readonly ChoiceOption[]
  value: string
  onSelect: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
        className="-ms-1 inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1 text-base font-semibold text-[rgb(var(--tint))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
      >
        {label}
        <ChevronDown className="h-4.5 w-4.5" aria-hidden="true" />
      </button>
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        options={options}
        value={value}
        onSelect={(next) => {
          onSelect(next)
          setOpen(false)
        }}
      />
    </>
  )
}
