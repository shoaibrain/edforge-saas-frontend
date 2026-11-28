/** Starts i18n in English for the school page tests; the strings come from the locale files. */
import { initI18n } from '@edforge/i18n'

export async function initSchoolPagesI18n() {
  await initI18n().changeLanguage('en')
}
