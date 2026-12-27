/**
 * The student and parent pages at iPhone and iPad sizes, run in WebKit and in Chromium with the same
 * mocked school. Each visit writes what it saw to e2e/webkit/out; compare.mjs keeps only what differs.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '../fixtures/test'
import { mockSampleSchool } from '../fixtures/sample-school'
import { classByKey, studentNamed } from '../../test-utils/fixtures/sample-school'

const OUT = join(process.cwd(), 'e2e/webkit/out')
const child = () => studentNamed('Ethan Carter')

const SHARED = ['/home', '/calendar', '/messages', '/search', '/settings', '/academics']
const PARENT_ONLY = ['/parent-portal', '/parent-portal/attendance', '/parent-portal/fees']
const PAGES: Record<'Parent' | 'Student', () => string[]> = {
  Parent: () => [...SHARED, '/fees', `/home/bus/${child().id}`, `/academics/students/${child().id}`, `/academics/classrooms/${classByKey('8B').id}`, ...PARENT_ONLY],
  Student: () => [...SHARED, `/academics/students/${child().id}`, `/academics/classrooms/${classByKey('8B').id}`, '/student-portal'],
}

for (const role of ['Parent', 'Student'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${role} ${theme}`, () => {
      test.use({ role, theme, colorScheme: theme })
      test(`pages`, async ({ page }, info) => {
        test.setTimeout(600_000)
        await mockSampleSchool(page, { persona: role.toLowerCase() })
        const dir = join(OUT, info.project.name)
        mkdirSync(dir, { recursive: true })
        let errors: string[] = []
        page.on('pageerror', (e) => errors.push(`page error: ${e.message}`))
        page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
        for (const path of PAGES[role]()) {
          errors = []
          const name = `${role}-${theme}-${path.replace(/[0-9a-f-]{20,}/g, 'id').replace(/\W+/g, '_')}`
          const seen: Record<string, unknown> = { role, theme, path }
          try {
            await page.goto(path, { waitUntil: 'networkidle', timeout: 45_000 })
            await page.waitForTimeout(1500)
            Object.assign(seen, await page.evaluate(() => {
              const wide = window.innerWidth
              const label = (e: Element) => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').split(' ').slice(0, 3).join('.')} "${(e.textContent ?? '').trim().slice(0, 40)}"`
              const shown = [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => e.checkVisibility())
              return {
                at: location.pathname,
                sideways: document.documentElement.scrollWidth - wide,
                offRight: shown.filter((e) => e.getBoundingClientRect().right > wide + 1 && e.children.length === 0).map(label).slice(0, 15),
                clipped: shown.filter((e) => e.children.length === 0 && e.textContent?.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis').map(label).slice(0, 15),
                collapsed: shown.filter((e) => e.matches('button, a, input, select') && (e.getBoundingClientRect().width < 4 || e.getBoundingClientRect().height < 4)).map(label).slice(0, 15),
                boxes: shown.filter((e) => e.matches('h1, h2, nav, button, input, select, table')).map((e) => ({ what: label(e), ...(({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }))(e.getBoundingClientRect()) })).slice(0, 80),
              }
            }))
            await page.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled' })
          } catch (e) {
            seen.failed = String(e).split('\n')[0]
          }
          seen.errors = errors.slice(0, 10)
          writeFileSync(join(dir, `${name}.json`), JSON.stringify(seen, null, 1))
        }
      })
    })
  }
}
