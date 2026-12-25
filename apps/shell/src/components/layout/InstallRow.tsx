/**
 * The ask to add EdForge to the Home Screen: a row at the top of Today that
 * pushes the page down, never a layer over it. Android has its own install
 * dialog; Safari on an iPhone or iPad is shown the three steps. A desktop is
 * not asked.
 */
import { useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Modal, cn, focusRingInset, useIsPhone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useActiveSchool } from '../../lib/shell-context'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { useTouchWide } from '../../hooks/useTouchWide'
import { dismissInstallAsk, useInstallAsk } from '../../lib/install-ask'
import { monogramOf } from '../../lib/shell-people'
import { InstallSteps } from './InstallSteps'

export function InstallRow({ className }: { className?: string }) {
  const phone = useIsPhone()
  const tablet = useTouchWide()
  const { way, install } = useInstallPrompt()
  const asking = useInstallAsk()
  if (!asking || !way || !(phone || tablet)) return null
  return <Ask way={way} install={install} className={className} />
}

function Ask({ way, install, className }: { way: 'prompt' | 'ios'; install: () => Promise<unknown>; className?: string }) {
  const { t } = useTranslation(['nav', 'common'])
  const { activeSchool } = useActiveSchool()
  const [steps, setSteps] = useState(false)
  const notNow = () => {
    dismissInstallAsk()
    toast(t('nav:accountSheet.install.later'))
  }
  // The browser's own dialog is answered once, either way.
  const ask = () => (way === 'ios' ? setSteps(true) : void install().finally(dismissInstallAsk))

  return (
    <section
      aria-labelledby="install-title"
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-[rgb(var(--background-secondary))] py-3 pl-3.5 pr-3 shadow-sm', className)}
    >
      <span aria-hidden="true" className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-[rgb(var(--tint))] text-phone-subhead font-bold text-[rgb(var(--on-tint))]">
        {monogramOf(activeSchool?.name)}
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="install-title" className="m-0 text-base font-semibold leading-5.5 text-[rgb(var(--text-primary))]">{t('nav:accountSheet.install.title')}</h2>
        <p className="m-0 mt-0.5 text-sm leading-5 text-[rgb(var(--text-secondary))]">{t(way === 'ios' ? 'nav:accountSheet.install.body' : 'nav:accountSheet.install.bodyAndroid')}</p>
      </div>
      <div className="flex flex-none items-center gap-1 phone:w-full phone:justify-between phone:pl-14">
        <Button variant="gray" onClick={ask}>
          {t(way === 'ios' ? 'nav:accountSheet.install.showMe' : 'nav:accountSheet.install.install')}
        </Button>
        <button
          type="button"
          onClick={notNow}
          aria-label={t('nav:accountSheet.install.notNow')}
          className={cn('grid h-11 w-11 flex-none place-items-center rounded-full border-0 bg-transparent text-[rgb(var(--text-secondary))]', focusRingInset)}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <Modal
        open={steps}
        onClose={() => setSteps(false)}
        title={t('nav:accountSheet.install.title')}
        description={t('nav:accountSheet.install.inSafari')}
        presentation="auto"
        size="sm"
        footer={
          <div className="flex w-full justify-center">
            <Button
              variant="plain"
              onClick={() => {
                setSteps(false)
                dismissInstallAsk()
              }}
            >
              {t('nav:accountSheet.install.done')}
            </Button>
          </div>
        }
      >
        <InstallSteps />
      </Modal>
    </section>
  )
}
