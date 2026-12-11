/**
 * Footer of the sign-in and password-reset pages. It sits on the ground
 * strip under the town, never over the drawing: the legal links only. The
 * page language comes from the device or account preference
 * (useSignInLanguage), so there is no language switch here.
 */

import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'

export function AuthFooter() {
  const { t } = useTranslation('auth')
  return (
    <footer className="si-foot">
      <nav className="si-foot-links">
        <Link to="/privacy">{t('legal.privacy', 'Privacy')}</Link>
        <Link to="/terms">{t('legal.terms', 'Terms')}</Link>
        <Link to="/security">{t('legal.security', 'Security')}</Link>
      </nav>
    </footer>
  )
}
