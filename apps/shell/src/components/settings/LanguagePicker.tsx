import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { Check, ChevronDown } from 'lucide-react'
import { LANGUAGE_LABELS, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { cn } from '@/lib/utils'

/** English and Nepali only: the two locales the platform ships. */
export const PICKER_LANGUAGES: readonly SupportedLanguage[] = ['en', 'ne']

export interface LanguagePickerProps {
  value: SupportedLanguage
  onChange: (language: SupportedLanguage) => void
  /** The visible label this picker belongs to, for screen readers. */
  label: string
  disabled?: boolean
  size?: 'md' | 'sm'
  /** Open the list in place rather than in a portal, e.g. inside a popover. */
  inline?: boolean
  className?: string
}

/**
 * One language picker everywhere: each option shows its own name first, in its
 * own script, with the English name under it.
 */
export function LanguagePicker({ value, onChange, label, disabled, size = 'md', inline, className }: LanguagePickerProps) {
  const { t } = useTranslation('settings')
  return (
    <Listbox as="div" className="relative" value={value} onChange={onChange} disabled={disabled}>
      <ListboxButton
        aria-label={`${label}: ${LANGUAGE_LABELS[value]}`}
        className={cn(
          'inline-flex items-center justify-between gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 font-semibold text-[rgb(var(--text-primary))]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))] disabled:opacity-50',
          size === 'md' ? 'h-10 min-w-44 text-sm' : 'h-8 min-w-30 text-sm',
          className,
        )}
      >
        <span lang={value}>{LANGUAGE_LABELS[value]}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </ListboxButton>
      <ListboxOptions
        anchor={inline ? undefined : 'bottom end'}
        className={cn(
          'z-[60] w-60 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1.5 shadow-popover [--anchor-gap:6px] focus:outline-none',
          inline && 'absolute right-0 top-full mt-1.5',
        )}
      >
        {PICKER_LANGUAGES.map((code) => (
          <ListboxOption
            key={code}
            value={code}
            lang={code}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 data-[focus]:bg-[rgb(var(--background-primary))]"
          >
            {({ selected }) => (
              <>
                <span className="flex-1">
                  <b className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{LANGUAGE_LABELS[code]}</b>
                  {code !== 'en' && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{t(`parts.languages.${code}`)}</span>}
                </span>
                {selected && <Check className="h-4 w-4 text-[rgb(var(--crayon-teal-ink))]" aria-hidden="true" />}
              </>
            )}
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  )
}
