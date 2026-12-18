import { useMemo } from 'react'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { phoneDigits } from '../../../../lib/school/admission'
import { classNames, gradeWord, sectionLetter } from '../../classes/classes-model'

const NE_DIGITS = '०१२३४५६७८९'

/** The Admit screen's words: grades, classes, phones and dates the way the reader writes them. */
export function useAdmitWords() {
  const { t, i18n } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const language = i18n.language ?? 'en'
  return useMemo(() => {
    const ne = /^ne\b/i.test(language)
    const digits = (v: number | string) => (ne ? String(v).replace(/\d/g, (c) => NE_DIGITS[Number(c)]) : String(v))
    const grade = (code: string) => gradeWord(code, t, digits)
    const rel = (r: string) => t(`admit.rel.${r}`, { defaultValue: r })
    return {
      t,
      digits,
      grade,
      classCode: (g: string, letter: string, single: boolean) => classNames(g, letter, single, t, digits, language).code,
      className: (g: string, letter: string, single: boolean) => (single || !letter ? grade(g) : t('admit.className', { grade: grade(g), letter: sectionLetter(letter, language) })),
      rel,
      relLower: (r: string) => t(`admit.relLower.${r}`, { defaultValue: rel(r) }),
      phone: (raw: string) => {
        const p = phoneDigits(raw)
        return digits(p.length === 10 ? `${p.slice(0, 4)}-${p.slice(4)}` : p)
      },
      date: (iso: string) => format(iso, 'long'),
    }
  }, [t, language, format])
}

export type AdmitWords = ReturnType<typeof useAdmitWords>
