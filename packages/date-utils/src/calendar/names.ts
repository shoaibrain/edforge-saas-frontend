/**
 * The one table of Bikram Sambat month and weekday names (decision C-D1):
 * common usage, as parents read it daily (ne असोज, पुष, फागुन). The English
 * spellings match the shared-types names ("Baishakh", "Ashadh"), so one page
 * never spells a month two ways (#752 CAL-11). Short English labels keep
 * Ashadh and Ashwin apart ("Asa", "Asw"). Short Nepali weekday headers drop
 * "बार". Formal Nepali spellings stay with the shared-types names, for
 * government exports only.
 */

export const BS_MONTH_NAMES_EN: readonly string[] = [
  'Baishakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin',
  'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
]

export const BS_MONTH_NAMES_NE: readonly string[] = [
  'बैशाख', 'जेठ', 'असार', 'श्रावण', 'भदौ', 'असोज',
  'कार्तिक', 'मंसिर', 'पुष', 'माघ', 'फागुन', 'चैत्र',
]

const BS_MONTH_SHORT_EN: readonly string[] = [
  'Bai', 'Jes', 'Asa', 'Shr', 'Bha', 'Asw', 'Kar', 'Man', 'Pou', 'Mag', 'Fal', 'Cha',
]

export const DAY_NAMES_EN: readonly string[] = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
]

export const DAY_NAMES_NE: readonly string[] = [
  'आइतबार', 'सोमबार', 'मंगलबार', 'बुधबार', 'बिहीबार', 'शुक्रबार', 'शनिबार',
]

const DAY_SHORT_EN: readonly string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY_SHORT_NE: readonly string[] = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिही', 'शुक्र', 'शनि']
/** Two-letter headers for a small picker grid. */
const DAY_NARROW_EN: readonly string[] = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const DAY_NARROW_NE: readonly string[] = ['आ', 'सो', 'मं', 'बु', 'बि', 'शु', 'श']

const AD_MONTH_SHORT_EN: readonly string[] = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const AD_MONTH_SHORT_NE: readonly string[] = ['जन', 'फेब', 'मार्च', 'अप्रि', 'मे', 'जुन', 'जुला', 'अग', 'सेप्ट', 'अक्टो', 'नोभे', 'डिसे']
const AD_MONTH_LONG_NE: readonly string[] = ['जनवरी', 'फेब्रुअरी', 'मार्च', 'अप्रिल', 'मे', 'जुन', 'जुलाई', 'अगस्ट', 'सेप्टेम्बर', 'अक्टोबर', 'नोभेम्बर', 'डिसेम्बर']

/** The names full Nepali locale data gives; Chrome ships none, so they are written here. */
const AD_MONTH_LONG_NE: readonly string[] = ['जनवरी', 'फेब्रुअरी', 'मार्च', 'अप्रिल', 'मे', 'जुन', 'जुलाई', 'अगस्ट', 'सेप्टेम्बर', 'अक्टोबर', 'नोभेम्बर', 'डिसेम्बर']

/** `narrow` is for weekdays only (a month treats it as `short`). */
export type NameForm = 'long' | 'short' | 'narrow'

const isNepali = (language?: string | null) => typeof language === 'string' && /^ne(\b|[-_])/i.test(language)

/** A BS month's name (month 1–12) in the UI language. */
export function bsMonthName(month: number, language?: string | null, form: NameForm = 'long'): string {
  const names = isNepali(language) ? BS_MONTH_NAMES_NE : form === 'long' ? BS_MONTH_NAMES_EN : BS_MONTH_SHORT_EN
  return names[month - 1] ?? String(month)
}

/** A weekday's name (0 = Sunday … 6 = Saturday) in the UI language. */
export function weekdayName(weekday: number, language?: string | null, form: NameForm = 'long'): string {
  const ne = isNepali(language)
  const names =
    form === 'narrow' ? (ne ? DAY_NARROW_NE : DAY_NARROW_EN) : form === 'short' ? (ne ? DAY_SHORT_NE : DAY_SHORT_EN) : ne ? DAY_NAMES_NE : DAY_NAMES_EN
  return names[((weekday % 7) + 7) % 7]
}

/** An AD month's short name (month 1–12), shown small beside a BS day: "Nov", "नोभे". */
export function adMonthShort(month: number, language?: string | null): string {
  return (isNepali(language) ? AD_MONTH_SHORT_NE : AD_MONTH_SHORT_EN)[month - 1] ?? String(month)
}

/** An AD month's full name (month 1–12) in the UI language. */
export function adMonthName(month: number, language?: string | null): string {
  if (isNepali(language)) return AD_MONTH_LONG_NE[month - 1] ?? String(month)
  return new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, month - 1, 1))
}
