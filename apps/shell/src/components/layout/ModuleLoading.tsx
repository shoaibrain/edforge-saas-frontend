/**
 * What a module shows while its remote loads. On a phone, at the module's
 * root, it is the root page's own shape (the large title, the search, two
 * cards), so the first open does not flash a blank page under a small section
 * title before the large title arrives (L-11). Everywhere else it is the
 * quiet loader.
 */
import { MobilePageFrame, useIsPhone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePathname } from '../../hooks/useSidebarModule'
import { LoadingScreen } from './LoadingScreen'

export function ModuleLoading({ moduleId }: { moduleId: 'finance' }) {
  const isPhone = useIsPhone()
  const pathname = usePathname().replace(/\/+$/, '')
  const { t } = useTranslation('nav')
  const { t: tErrors } = useTranslation('errors')
  if (!isPhone || pathname !== `/${moduleId}`) return <LoadingScreen />

  const block = 'animate-pulse rounded-xl bg-[rgb(var(--background-secondary))]'
  return (
    <MobilePageFrame
      chrome="root"
      title={t(`module.${moduleId}`)}
      accessory={<span aria-hidden="true" className="block h-11 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" />}
    >
      <div role="status" aria-label={tErrors('loadingModule')} className="flex flex-col gap-5">
        <span aria-hidden="true" className={`${block} h-28`} />
        <span aria-hidden="true" className={`${block} h-18`} />
      </div>
    </MobilePageFrame>
  )
}
