/**
 * The date line under the title. The design draws it as a button; what it opens
 * is the browser's own date picker, as every date field does (ruling 24 Dec 00:26).
 */
import { useRef } from 'react'
import { TimeDateLine, type TimeDateLineProps } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'
import { WORDS } from './words'

export function DateLine({ period, place, day, onDay }: Pick<TimeDateLineProps, 'period' | 'place'> & { day: string; onDay: (day: string) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const open = () => {
    try {
      picker.current?.showPicker()
    } catch {
      // A browser without showPicker opens its picker from the field itself.
      picker.current?.focus()
      picker.current?.click()
    }
  }
  return (
    <span className="relative inline-block">
      <TimeDateLine period={period} place={place} onOpen={open} />
      <PlainInput
        ref={picker}
        type="date"
        value={day}
        onChange={(event) => event.target.value && onDay(event.target.value)}
        aria-label={WORDS.goTo}
        tabIndex={-1}
        className="pointer-events-none absolute bottom-0 left-0 h-px w-px border-0 p-0 opacity-0"
      />
    </span>
  )
}
