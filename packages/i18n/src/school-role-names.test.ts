import { describe, expect, it } from 'vitest'
import en from './locales/en/settings.json'
import ne from './locales/ne/settings.json'

describe('school role names', () => {
  it.each([['en', en], ['ne', ne]])('%s names the librarian and support roles', (_lang, words) => {
    expect(words.usersAccess.schoolRole).toMatchObject({ Librarian: expect.any(String), Support: expect.any(String) })
  })
})
