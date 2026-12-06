/**
 * EXM-5: exam copy with a number agrees with it ("1 student has", "2 students
 * have"), in English and Nepali, and grades read as grades ("Grade 1").
 */
import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/academics.json'
import ne from '@edforge/i18n/locales/ne/academics.json'
import { useAcademicsI18n } from '../../i18n'

const KEYS = [
  'form.papers.taughtIn',
  'overview.subjectsCount',
  'overview.studentsCount',
  'overview.markedOf',
  'marks.total2',
  'hero.sentence.inProgressMarked',
  'hero.sentence.inProgressTodayMarked',
  'cards.publishTogether',
  'confirm.scheduled_in_progress.bodyCount',
  'confirm.closed_published.body',
  'confirm.closed_published.cta',
]

const at = (src: unknown, path: string) => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], src)

describe('exam copy plurals', () => {
  it('has _one and _other in en and ne for every counted exam string', () => {
    for (const key of KEYS) {
      for (const [lang, src] of [['en', en], ['ne', ne]] as const) {
        expect(typeof at(src, `examModule.${key}_one`), `${lang} ${key}_one`).toBe('string')
        expect(typeof at(src, `examModule.${key}_other`), `${lang} ${key}_other`).toBe('string')
        expect(at(src, `examModule.${key}`), `${lang} ${key} has no bare form left`).toBeUndefined()
      }
    }
  })

  it('agrees with the number in English', () => {
    const { result } = renderHook(() => useAcademicsI18n())
    const t = result.current.t
    expect(t('examModule.marks.total2', { count: 1, value: '1' })).toBe('1 student has a saved mark on this paper.')
    expect(t('examModule.marks.total2', { count: 3, value: '3' })).toBe('3 students have a saved mark on this paper.')
    const line = t('examModule.overview.markedLine', {
      papers: t('examModule.overview.subjectsCount', { count: 1, value: '1' }),
      students: t('examModule.overview.studentsCount', { count: 1, value: '1' }),
    })
    expect(line).toBe('1 subject × 1 student')
    expect(t('examModule.form.papers.taughtIn', { count: 1, grades: '1' })).toBe('Courses taught in Grade 1')
    expect(t('examModule.form.papers.taughtIn', { count: 2, grades: '9, 10' })).toBe('Courses taught in Grades 9, 10')
    expect(t('examModule.confirm.closed_published.cta', { count: 1, value: '1' })).toBe('Publish exam and 1 result card')
  })
})
