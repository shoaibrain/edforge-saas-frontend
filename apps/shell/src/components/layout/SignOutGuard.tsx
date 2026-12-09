/**
 * Sign-out with roll calls still on this device (S1-10): the menu already
 * tried to send them; whatever is left is named, and signing out anyway
 * removes it from the device. No silent data loss.
 */
import { Button, Modal, ModalFooter } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useAuthStore } from '../../stores/auth.store'

export function SignOutGuard() {
  const { t, i18n } = useTranslation('nav')
  const unsent = useAuthStore((s) => s.unsentOnSignOut)
  const cancel = useAuthStore((s) => s.cancelSignOut)
  const logout = useAuthStore((s) => s.logout)
  if (!unsent) return null
  const n = localDigits(unsent, normalizePlatformLanguage(i18n.language))
  return (
    <Modal open onClose={cancel} title={t('unsentOnSignOut.title', { count: unsent, n })} description={t('unsentOnSignOut.body')} size="sm" presentation="auto">
      <ModalFooter>
        <Button variant="outline" onClick={cancel}>{t('unsentOnSignOut.cancel')}</Button>
        <Button variant="danger" onClick={() => void logout()}>{t('unsentOnSignOut.confirm')}</Button>
      </ModalFooter>
    </Modal>
  )
}
