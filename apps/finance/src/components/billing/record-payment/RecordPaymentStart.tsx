/**
 * Before anyone is picked: a large "Who is paying?" search beside a short
 * explanation of how recording works.
 */

import { Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { StudentSearchInput, type SelectedStudent } from '../StudentSearchInput'

interface RecordPaymentStartProps {
  schoolId: string
  family: boolean
  onPick: (student: SelectedStudent | null) => void
}

const STEPS = [
  ['recordPayment.start.step1Title', 'recordPayment.start.step1Body'],
  ['recordPayment.start.step2Title', 'recordPayment.start.step2Body'],
  ['recordPayment.start.step3Title', 'recordPayment.start.step3Body'],
] as const

export function RecordPaymentStart({ schoolId, family, onPick }: RecordPaymentStartProps) {
  const { t } = useTranslation('payments')

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
      <section className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-5">
        <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('recordPayment.start.who')}</h2>
        <p className="mb-4 mt-1 text-sm text-[rgb(var(--text-tertiary))]">
          {t(family ? 'recordPayment.start.whoFamilyHint' : 'recordPayment.start.whoHint')}
        </p>
        <StudentSearchInput
          schoolId={schoolId}
          value={null}
          onChange={onPick}
          placeholder={t('recordPayment.studentSearchPlaceholder')}
        />
      </section>

      <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]">
        <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <Wallet className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
          <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('recordPayment.panel.title')}</h2>
        </div>
        <ol className="space-y-4 px-4 py-5">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-sm font-bold text-[rgb(var(--state-success-fg))]">
                {i + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t(title)}</span>
                <span className="mt-0.5 block text-sm text-[rgb(var(--text-tertiary))]">{t(body)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
