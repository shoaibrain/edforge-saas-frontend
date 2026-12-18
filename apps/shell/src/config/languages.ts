/**
 * The languages EdForge offers (LG-1). One entry per language the app ships
 * a translation for; adding a language is a new entry here and its locale
 * files, never new code. Names come from the browser's own language data
 * (Intl.DisplayNames): each language in its own script, and its name in the
 * reading language beneath.
 */
import { SUPPORTED_LANGUAGES, LANGUAGE_LABELS, type SupportedLanguage } from '@edforge/i18n'

export interface AppLanguage {
  id: SupportedLanguage
  /** Not every screen is translated yet: the row says "Some screens in English". */
  partial?: boolean
  /** Written right to left (Urdu, Arabic): the name runs right to left inside its row. */
  rtl?: boolean
}

export const APP_LANGUAGES: readonly AppLanguage[] = SUPPORTED_LANGUAGES.map((id) => ({ id }))

function displayName(code: string, inLanguage: string): string | undefined {
  try {
    return new Intl.DisplayNames([inLanguage], { type: 'language' }).of(code)
  } catch {
    return undefined
  }
}

/** The language's name in its own script: "नेपाली", "English". */
export function selfName(id: SupportedLanguage): string {
  return LANGUAGE_LABELS[id] ?? displayName(id, id) ?? id
}

/** The language's name in the language being read: "Nepali" in English, "अंग्रेजी" in Nepali. */
export function readingName(id: SupportedLanguage, reading: string): string {
  return displayName(id, reading) ?? selfName(id)
}

/** The base of a locale or language tag: "ne-NP" -> "ne". */
export function baseLanguage(tag: string | undefined | null): string {
  return (tag ?? '').toLowerCase().split(/[-_]/)[0]
}
