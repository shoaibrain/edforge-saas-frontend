import { toPlatformLanguage, type SupportedLanguage } from '@edforge/i18n'

/** The language i18n starts in. Its detector also writes here (the browser's language, every switch). */
export const DEVICE_LANGUAGE_KEY = 'edforge-language'
/** A language the person picked on this device; only `setDeviceLanguage` writes it. */
export const DEVICE_CHOICE_KEY = 'edforge-language-choice'

export const preferencesKey = (userId: string | undefined) => ['preferences', userId] as const

let deviceChoice: SupportedLanguage | null = null

function readDevice(): SupportedLanguage | null {
  try {
    const choice = window.localStorage.getItem(DEVICE_CHOICE_KEY)
    if (choice === 'en' || choice === 'ne') return choice
    // Before the choice had its own key, only the avatar menu's NP button put
    // Nepali in the i18n key on an English browser: keep that as a choice.
    return window.localStorage.getItem(DEVICE_LANGUAGE_KEY) === 'ne' ? 'ne' : null
  } catch {
    return null
  }
}

/** Reads the device's choice once, before i18n starts and writes to its own key. */
export function captureDeviceLanguage(): void {
  deviceChoice = readDevice()
}

export function deviceLanguage(): SupportedLanguage | null {
  return deviceChoice
}

export function setDeviceLanguage(language: SupportedLanguage): void {
  deviceChoice = language
  try {
    window.localStorage.setItem(DEVICE_CHOICE_KEY, language)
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
