/**
 * The words in settings-pages.json load with the pages router.tsx wraps in
 * withSettingsWords. A screen elsewhere that used one would show a raw key,
 * so only those pages' own folders may name them.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import words from '../../../../../../packages/i18n/src/locales/en/settings-pages.json'

const SRC = join(__dirname, '../../..')

const LOADED_WITH = [
  'pages/settings/',
  'pages/academics-setup/',
  'pages/people/roles',
  'pages/people/access',
  'components/settings/',
  'components/year-end/',
  'components/people/roles/',
]

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === '__tests__') return []
    return statSync(path).isDirectory() ? sources(path) : /(?<!\.test)\.tsx?$/.test(name) ? [path] : []
  })

const KEY = new RegExp(`['"\`](settings:)?(${Object.keys(words).join('|')})\\.[A-Za-z]`)

describe('the words Settings loads with its pages', () => {
  it('are used only by pages that load them', () => {
    const elsewhere = sources(SRC)
      .filter((file) => {
        const text = readFileSync(file, 'utf8')
        return /useTranslation\([^)]*'settings'|settings:|ns: 'settings'/.test(text) && KEY.test(text)
      })
      .map((file) => relative(SRC, file))
      .filter((file) => !LOADED_WITH.some((dir) => file.startsWith(dir)))
    expect(elsewhere).toEqual([])
  })
})
