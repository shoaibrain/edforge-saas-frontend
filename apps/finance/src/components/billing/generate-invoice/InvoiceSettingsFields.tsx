/**
 * The invoice's settings, shared by One student and Batch: academic year,
 * billing period, due date, the balance brought forward, and a note.
 */

import { useId, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { DateInput, Input, Select, Switch, Textarea, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import {
  BILLING_PERIOD_MAX,
  TERM_OPTIONS,
  localDatePlus,
  localEndOfMonth,
  type InvoiceSettings,
} from './types'
import { LINK_BUTTON } from './styles'

const TERM_LABEL_KEYS = ['termFirst', 'termSecond', 'termThird', 'termFourth'] as const
const NOTES_MAX = 500

interface InvoiceSettingsFieldsProps {
  value: InvoiceSettings
  onChange: (next: InvoiceSettings) => void
  academicYears: ReadonlyArray<{ name: string; isCurrent?: boolean }>
  settings: ResolvedSettings
  variant: 'one' | 'batch'
  /** Replaces the brought-forward help text, e.g. with the student's figures. */
  broughtForwardHint?: ReactNode
  /** Shown once the operator has tried to submit without these. */
  showErrors?: boolean
}

export function InvoiceSettingsFields({
  value,
  onChange,
  academicYears,
  settings,
  variant,
  broughtForwardHint,
  showErrors,
}: InvoiceSettingsFieldsProps) {
  const { t } = useTranslation('payments')
  const id = useId()
  const isTerm = (TERM_OPTIONS as readonly string[]).includes(value.billingPeriod)
  const [otherOpen, setOtherOpen] = useState(!!value.billingPeriod && !isTerm)
  const [noteOpen, setNoteOpen] = useState(!!value.notes)
  const set = (patch: Partial<InvoiceSettings>) => onChange({ ...value, ...patch })
  const dueBs = bsSubOf(value.dueDate, settings)
  const periodMissing = showErrors && !value.billingPeriod.trim()
  const dueMissing = showErrors && !value.dueDate

  return (
    <div className="space-y-4">
      <Select
        label={t('generateInvoices.settings.academicYear')}
        required
        value={value.academicYear}
        onChange={(year) => set({ academicYear: year ?? '' })}
        options={academicYears.map((y) => ({
          value: y.name,
          label: y.isCurrent ? `${y.name} (${t('generateInvoices.settings.current')})` : y.name,
        }))}
      />

      <div>
        <span id={`${id}-period`} className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
          {t('generateInvoices.settings.billingPeriod')}
        </span>
        <div role="radiogroup" aria-labelledby={`${id}-period`} className="flex flex-wrap gap-1.5">
          {TERM_OPTIONS.map((term, i) => {
            const on = !otherOpen && value.billingPeriod === term
            return (
              <button
                key={term}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setOtherOpen(false)
                  set({ billingPeriod: term })
                }}
                className={cn(
                  'h-8 rounded-full border px-3 text-sm font-medium transition-colors',
                  on
                    ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]'
                    : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-secondary))]',
                )}
              >
                {t(`generateInvoices.settings.${TERM_LABEL_KEYS[i]}`)}
              </button>
            )
          })}
          <button
            type="button"
            role="radio"
            aria-checked={otherOpen}
            onClick={() => {
              setOtherOpen(true)
              if (isTerm) set({ billingPeriod: '' })
            }}
            className={cn(
              'h-8 rounded-full border px-3 text-sm font-medium transition-colors',
              otherOpen
                ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]'
                : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-secondary))]',
            )}
          >
            {t('generateInvoices.settings.termOther')}
          </button>
        </div>
        {otherOpen && (
          <Input
            size="sm"
            className="mt-2"
            value={value.billingPeriod}
            onChange={(e) => set({ billingPeriod: e.target.value })}
            maxLength={BILLING_PERIOD_MAX}
            aria-label={t('generateInvoices.settings.otherLabel')}
            placeholder={t('generateInvoices.settings.otherPlaceholder')}
          />
        )}
        {periodMissing ? (
          <p role="alert" className="mt-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
            {t('generateInvoices.settings.billingPeriodRequired')}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-[rgb(var(--text-tertiary))]">
            {t(
              variant === 'batch'
                ? 'generateInvoices.settings.billingPeriodHelpBatch'
                : 'generateInvoices.settings.billingPeriodHelpOne',
            )}
          </p>
        )}
      </div>

      <div>
        <DateInput
          label={t('generateInvoices.settings.dueDate')}
          value={value.dueDate}
          onChange={(dueDate) => set({ dueDate })}
          calendarSystem={settings.calendarSystem}
          error={dueMissing ? t('generateInvoices.settings.dueRequired') : undefined}
        />
        {dueBs && <p className="mt-1 font-mono text-xs text-[rgb(var(--text-tertiary))]">BS {dueBs}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(
            [
              ['dueIn15', () => localDatePlus(15)],
              ['dueIn30', () => localDatePlus(30)],
              ['dueEndOfMonth', () => localEndOfMonth()],
            ] as const
          ).map(([key, pick]) => (
            <button
              key={key}
              type="button"
              onClick={() => set({ dueDate: pick() })}
              className="h-7 rounded-md border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-2.5 text-xs text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-secondary))]"
            >
              {t(`generateInvoices.settings.${key}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl bg-[rgb(var(--background-secondary))] p-3">
        <Switch
          size="sm"
          checked={value.includeBalanceBroughtForward}
          onChange={(includeBalanceBroughtForward) => set({ includeBalanceBroughtForward })}
          label={t('generateInvoices.settings.broughtForward')}
          description={broughtForwardHint ?? t('generateInvoices.settings.broughtForwardHelp')}
        />
        {variant === 'batch' && (
          <Switch
            size="sm"
            checked={value.skipZeroTotal}
            onChange={(skipZeroTotal) => set({ skipZeroTotal })}
            label={t('generateInvoices.settings.skipZero')}
            description={t('generateInvoices.settings.skipZeroHelp')}
          />
        )}
      </div>

      {noteOpen ? (
        <div>
          <label htmlFor={`${id}-note`} className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
            {t('generateInvoices.settings.note')}
          </label>
          <Textarea
            id={`${id}-note`}
            value={value.notes}
            onChange={(e) => set({ notes: e.target.value })}
            rows={3}
            maxLength={NOTES_MAX}
            placeholder={t('generateInvoices.settings.notePlaceholder')}
          />
        </div>
      ) : (
        <button type="button" onClick={() => setNoteOpen(true)} className={LINK_BUTTON}>
          <Plus className="h-3.5 w-3.5" />
          {t(variant === 'batch' ? 'generateInvoices.settings.addNoteBatch' : 'generateInvoices.settings.addNote')}
        </button>
      )}
    </div>
  )
}
