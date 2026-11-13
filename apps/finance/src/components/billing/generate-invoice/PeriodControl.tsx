/**
 * "Billing for": the billing period and academic year, in the fees card's
 * header. They decide what is due and what counts as already billed, so they
 * sit with the fees. Nothing is preselected.
 */

import { useState } from 'react'
import { Input, Select } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { BILLING_PERIOD_MAX, TERM_OPTIONS } from './types'

const TERM_LABEL_KEYS = ['termFirst', 'termSecond', 'termThird', 'termFourth'] as const
const OTHER = '__other'

/** "first term" typed under Other is the First Term chip. */
export function canonicalPeriod(text: string): string {
  const match = TERM_OPTIONS.find((term) => term.toLowerCase() === text.trim().toLowerCase())
  return match ?? text
}

interface PeriodControlProps {
  billingPeriod: string
  onBillingPeriodChange: (period: string) => void
  academicYear: string
  onAcademicYearChange: (year: string) => void
  academicYears: ReadonlyArray<{ name: string; isCurrent?: boolean }>
  showErrors?: boolean
  /** A chosen fee bills once per month or quarter, so the period decides what is billed. */
  perPeriodFees?: boolean
}

export function PeriodControl(props: PeriodControlProps) {
  const { t } = useTranslation('payments')
  const isTerm = (TERM_OPTIONS as readonly string[]).includes(props.billingPeriod)
  const [other, setOther] = useState(!!props.billingPeriod && !isTerm)
  const missing = props.showErrors && !props.billingPeriod.trim()

  return (
    <div className="ml-auto flex flex-col items-end gap-1">
    <div className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
      <span className="font-medium">{t('generateInvoices.period.billingFor')}</span>
      <Select
        size="sm"
        className="w-40"
        aria-label={t('generateInvoices.settings.billingPeriod')}
        buttonClassName={missing ? 'border-[rgb(var(--state-danger-border))]' : undefined}
        placeholder={t('generateInvoices.period.choose')}
        value={other ? OTHER : isTerm ? props.billingPeriod : null}
        onChange={(value) => {
          if (value === OTHER) {
            setOther(true)
            props.onBillingPeriodChange('')
          } else {
            setOther(false)
            props.onBillingPeriodChange(value ?? '')
          }
        }}
        options={[
          ...TERM_OPTIONS.map((term, i) => ({ value: term, label: t(`generateInvoices.settings.${TERM_LABEL_KEYS[i]}`) })),
          { value: OTHER, label: t('generateInvoices.settings.termOther') },
        ]}
      />
      {other && (
        <Input
          size="sm"
          className="w-44"
          value={props.billingPeriod}
          onChange={(e) => props.onBillingPeriodChange(e.target.value)}
          onBlur={(e) => props.onBillingPeriodChange(canonicalPeriod(e.target.value))}
          maxLength={BILLING_PERIOD_MAX}
          aria-label={t('generateInvoices.settings.otherLabel')}
          placeholder={t('generateInvoices.settings.otherPlaceholder')}
        />
      )}
      <Select
        size="sm"
        className="w-52"
        aria-label={t('generateInvoices.settings.academicYear')}
        value={props.academicYear}
        onChange={(year) => props.onAcademicYearChange(year ?? '')}
        options={props.academicYears.map((y) => ({
          value: y.name,
          label: y.isCurrent ? `${y.name} (${t('generateInvoices.settings.current')})` : y.name,
        }))}
      />
    </div>
    {props.perPeriodFees && (
      <p
        className={`text-xs ${missing ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-tertiary))]'}`}
        data-testid="period-per-period-hint"
      >
        {t('generateInvoices.period.perPeriodHint')}
      </p>
    )}
    </div>
  )
}
