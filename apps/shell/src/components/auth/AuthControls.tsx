import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'

export function BusyLabel({ children }: { children: string }) {
  return (
    <>
      <span className="si-dashes" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>{children}</span>
    </>
  )
}

export function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  const { t } = useTranslation('auth')
  return (
    <button
      type="button"
      className="si-eye"
      onClick={onToggle}
      aria-label={shown ? t('hidePassword', 'Hide password') : t('showPassword', 'Show password')}
      aria-pressed={shown}
    >
      {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
    </button>
  )
}
