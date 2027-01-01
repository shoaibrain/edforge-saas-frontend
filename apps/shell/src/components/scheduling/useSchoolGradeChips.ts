import { useEffect, useMemo, useState } from 'react'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { loadSettingsWords, useTranslation } from '@edforge/i18n'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import type { GradeChip } from './GradeChips'

function ownLabel(labels: Record<string, Record<string, string>>, code: string, language: string): string | undefined {
  const byLocale = labels[code]
  if (!byLocale) return undefined
  const lang = language.split('-')[0]
  const key = Object.keys(byLocale).find((k) => k === language) ?? Object.keys(byLocale).find((k) => k.split('-')[0] === lang)
  const saved = key ? byLocale[key]?.trim() : ''
  return saved || undefined
}

/** The school's grades as chips, or none while the school has no `enabledGradeLevels`. */
export function useSchoolGradeChips(schoolId: string | null): { grades: GradeChip[]; isLoading: boolean } {
  const { options, isLoading, source, labels } = useSchoolEnabledGradeOptions(schoolId)
  const { t, i18n } = useTranslation('settings')
  const language = i18n.language
  // Grade names are among the words Settings keeps out of the first load: no chips until they are in,
  // or a page outside Settings lists raw keys.
  const [words, setWords] = useState(() => !!i18n.getResource?.(i18n.resolvedLanguage ?? language, 'settings', 'wizard'))
  useEffect(() => {
    // If they can't be fetched the chips still show, under the names `gradeLabel` falls back to.
    const done = () => setWords(true)
    void loadSettingsWords().then(done, done)
  }, [])
  const grades = useMemo(
    () =>
      words && source === 'enabledGradeLevels'
        ? options.map((o) => ({ code: o.value, label: ownLabel(labels, o.value, language) ?? gradeLabel(t, o.value) }))
        : [],
    [words, options, source, labels, language, t],
  )
  return { grades, isLoading }
}
