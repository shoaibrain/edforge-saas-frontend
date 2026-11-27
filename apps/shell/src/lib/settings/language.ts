import { toPlatformLanguage, type SupportedLanguage } from '@edforge/i18n'

/** The device's language, as the i18n detector and the avatar menu keep it. */
export const DEVICE_LANGUAGE_KEY = 'edforge-language'

export const preferencesKey = (userId: string | undefined) => ['preferences', userId] as const

let deviceChoice: SupportedLanguage | null = null

function readDevice(): SupportedLanguage | null {
  try {
    const value = window.localStorage.getItem(DEVICE_LANGUAGE_KEY)
    return value === 'en' || value === 'ne' ? value : null
  } catch {
    return null
  }
}

/**
 * Reads the device's choice before i18n starts. The i18n detector writes the
 * browser language to the same key on its first run, so read afterwards a new
 * device would look as if someone had chosen.
 */
export function captureDeviceLanguage(): void {
  deviceChoice = readDevice()
}

export function deviceLanguage(): SupportedLanguage | null {
  return deviceChoice
}

export function setDeviceLanguage(language: SupportedLanguage): void {
  deviceChoice = language
  try {
    window.localStorage.setItem(DEVICE_LANGUAGE_KEY, language)
  } catch {
    // Private mode: the choice holds for this tab only.
  }
}

/**
 * A language the person saved. The server pre-fills `en-US` on first read, so
 * only `en` and `ne`, which the UI writes, count as a choice (until BA13).
 */
export function savedLanguage(value: unknown): SupportedLanguage | null {
  return value === 'en' || value === 'ne' ? value : null
}

export interface SignInLanguageInputs {
  /** `language` from `GET /users/:id/preferences`. */
  saved: unknown
  device: SupportedLanguage | null
  /** The workspace `defaultLocale`, e.g. `ne-NP`. */
  workspace: string | null | undefined
  browser: readonly string[] | string | undefined
}

/**
 * The language at sign-in: the person's saved choice, else this device's
 * current choice, else the workspace language, else the browser. The device
 * wins until the server holds a saved choice, so nobody is switched back to
 * English by the server's pre-filled default.
 */
export function resolveSignInLanguage({ saved, device, workspace, browser }: SignInLanguageInputs): SupportedLanguage {
  return savedLanguage(saved) ?? device ?? toPlatformLanguage(workspace) ?? toPlatformLanguage(browser) ?? 'en'
}
