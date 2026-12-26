/** A parent's Fees opens with what is owed across their children, so a child who is not on screen is never missed. */
import { Fragment, useEffect, useRef } from 'react'
import { formatSchoolDate, localDigits, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, ErrorState } from '@edforge/ui'
import type { ChildProfile } from '../../../hooks/useParentChildren'
import { useSettings } from '../../../lib/shell-context'
import { childFeesOf, familyOwedOf } from '../../v2/family-fees/model'
import { useFamilyBills } from '../../v2/family-fees/useFamilyFees'

/**
 * Reads every child's bills. On arriving, a child with nothing to pay gives way
 * to the one whose bill has waited longest, unless the address named a child.
 */
export function useOwedAcrossChildren(schoolId: string, kids: readonly ChildProfile[], shownId: string | undefined, named: boolean, onShow: (studentId: string) => void) {
  const settings = useSettings()
  const bills = useFamilyBills(schoolId, kids.map((k) => k.studentId))
  const today = schoolToday(settings.timezone)
  const owed = bills.byChild ? familyOwedOf(kids.map((k) => childFeesOf(k, bills.byChild?.get(k.studentId) ?? [], today))) : null
  const arrivedOn = useRef<string | undefined>(undefined)
  const settled = useRef(false)

  useEffect(() => {
    if (!shownId || settled.current) return
    arrivedOn.current ??= shownId
    if (!bills.byChild) return
    settled.current = true
    // A child picked while the bills were still coming in stays.
    if (!named && owed && shownId === arrivedOn.current && !owed.children.some((c) => c.studentId === shownId)) onShow(owed.first.child.studentId)
  })

  return { owed, unread: kids.length > 1 && bills.failed && !bills.byChild, retry: bills.retry }
}

/** A long figure may break after a comma: at large text it must not run out of its box. */
const breakable = (text: string) => text.split(',').map((part, i, all) => (i < all.length - 1 ? <Fragment key={i}>{part},<wbr /></Fragment> : part))

export function OwedAcrossChildren({ owed, unread, retry, shownId, formatCurrency, onShow }: ReturnType<typeof useOwedAcrossChildren> & {
  shownId: string
  formatCurrency: (amount: number) => string
  onShow: (studentId: string) => void
}) {
  const { t, i18n } = useTranslation('portal')
  if (unread) return <ErrorState size="inline" title={t('familyFees.unreachable')} onRetry={retry} />

  const elsewhere = owed?.children.filter((c) => c.studentId !== shownId) ?? []
  if (!owed || !elsewhere.length) return null

  const { child, bill } = owed.first
  const names = owed.children.map((c) => c.firstName)
  return (
    <section className="break-words rounded-xl border border-border-primary bg-background-secondary px-4 py-3">
      <p className="m-0 text-sm text-text-secondary" data-clarity-mask="true">
        {bill.daysLate > 0
          ? t('familyFees.lateHead', { name: child.firstName, what: bill.what, count: bill.daysLate, n: localDigits(String(bill.daysLate), i18n.language) })
          : t('familyFees.dueHead', { name: child.firstName, what: bill.what, day: formatSchoolDate(bill.due, 'monthDay', { language: i18n.language }) })}
      </p>
      <h2 className="mb-2 mt-1 text-base font-semibold text-text-primary" data-clarity-mask="true">
        {breakable(t('familyFees.forNames', { amount: formatCurrency(owed.total), names: names.length > 1 ? `${names.slice(0, -1).join(', ')}${t('familyToday.and')}${names[names.length - 1]}` : names[0] }))}
      </h2>
      <div className="flex flex-wrap gap-2">
        {elsewhere.map((c) => (
          <Button key={c.studentId} variant="secondary" size="sm" className="phone:h-11" onClick={() => onShow(c.studentId)}>
            {t('familyFees.seeBills', { name: c.firstName })}
          </Button>
        ))}
      </div>
    </section>
  )
}
