import { Check, Plus, Share, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'

/** Safari has no install button, so these are its three steps (design `navigation/install`). */
export function InstallSteps() {
  const { t, i18n } = useTranslation('nav')
  const steps: { icon: LucideIcon; title: string; where: string }[] = [
    { icon: Share, title: t('accountSheet.install.share'), where: t('accountSheet.install.shareWhere') },
    { icon: Plus, title: t('accountSheet.install.add'), where: t('accountSheet.install.addWhere') },
    { icon: Check, title: t('accountSheet.install.tapAdd'), where: t('accountSheet.install.tapAddWhere') },
  ]
  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0">
      {steps.map(({ icon: Icon, title, where }, i) => (
        <li key={title} className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-phone-footnote font-semibold text-[rgb(var(--text-primary))]">
            {localDigits(String(i + 1), i18n.language)}
          </span>
          <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[rgb(var(--background-secondary))] text-[rgb(var(--tint))]">
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <b className="block text-base font-semibold leading-5.5 text-[rgb(var(--text-primary))]">{title}</b>
            <small className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{where}</small>
          </span>
        </li>
      ))}
    </ol>
  )
}
