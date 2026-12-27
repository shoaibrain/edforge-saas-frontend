/**
 * What each role finds, through the real permission matrix: only the sign-in
 * and the school are made up.
 */
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'

const state = vi.hoisted(() => ({ user: null as unknown, path: '/home' }))
vi.mock('@tanstack/react-router', () => ({ useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path } }) }))
vi.mock('../../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('@edforge/abac', async (importOriginal) => {
  const real = await importOriginal<typeof Abac>()
  return { ...real, usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx) }
})

import { useSearchIndex } from '..'

const signIn = (role: string) => {
  state.user = { userId: 'u-1', tenantId: 't-1', globalRole: role === 'TenantAdmin' ? role : 'StandardUser', assignments: role === 'TenantAdmin' ? {} : { 'school-1': role } }
}
const index = () => {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useSearchIndex(), { wrapper }).result.current
}
const titles = (hits: { title: string }[]) => hits.map((h) => h.title)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  state.path = '/home'
})

describe('before typing', () => {
  it.each([
    ['TenantAdmin', 'Calendar', 'Classes, exams and school events', ['Admit a student', 'Bill students', 'Approve leave']],
    ['Principal', 'Finance', 'Payments, invoices and accounts', ['Approve leave']],
    ['Accountant', 'Payments', 'Every payment and its receipt', ['Take a payment', 'Bill students']],
  ])('%s gets the place that left their dock, and their usual jobs', (role, place, line, jobs) => {
    signIn(role)
    const { first, jobs: usual } = index()
    expect(first).toMatchObject({ title: place, detail: line, kind: 'page' })
    expect(titles(usual)).toEqual(jobs)
  })
  it('a teacher has every place in the dock, so none comes first', () => {
    signIn('Teacher')
    expect(index().first).toBeNull()
    expect(titles(index().jobs)).toEqual(['Take attendance'])
  })
})

describe('what a role can find', () => {
  it.each(['TenantAdmin', 'Principal', 'Teacher'])('%s finds the school Gradebook as a page', (role) => {
    signIn(role)
    expect(index().find('gradebook').hits).toContainEqual(expect.objectContaining({ kind: 'page', title: 'Gradebook', href: '/academics/classrooms?tab=gradebook' }))
  })
  it.each(['Parent', 'Accountant'])('%s does not find the Gradebook', (role) => {
    signIn(role)
    expect(titles(index().find('gradebook').hits)).not.toContain('Gradebook')
  })
  it('an admin finds a setting by its own name, under its page, with its next step', () => {
    signIn('TenantAdmin')
    expect(index().find('two step').hits).toEqual([
      expect.objectContaining({ title: 'Two-step sign-in', detail: 'Settings › Security', next: { label: 'Open the setting', href: '/settings/security' } }),
    ])
    expect(titles(index().find('mfa').hits)).toEqual(['Two-step sign-in'])
  })
  it.each(['Principal', 'Teacher', 'Accountant', 'Parent', 'Student'])('%s finds no school setting', (role) => {
    signIn(role)
    expect(index().entries.filter((h) => h.kind === 'setting')).toEqual([])
  })
  it.each(['Principal', 'Teacher'])('%s asking for a school setting learns it is the admin’s, not that it doesn’t exist', (role) => {
    signIn(role)
    const { find } = index()
    expect(find('two step')).toMatchObject({ hits: [], notYours: 'setting', didYouMean: null, askAgain: null })
    expect(find('time zone').notYours).toBe('setting')
    // Their own language is under their account, and a plain miss stays a plain miss.
    expect([find('language').notYours, find('zzzq').notYours]).toEqual([null, null])
  })
  it('an admin is never told a setting is someone else’s', () => {
    signIn('TenantAdmin')
    expect(index().find('two step').notYours).toBeNull()
  })
  it.each(['Teacher', 'Nurse', 'Counselor', 'Parent', 'Student'])('%s finds nothing of the school’s money', (role) => {
    signIn(role)
    expect(index().entries.filter((h) => h.href.startsWith('/finance'))).toEqual([])
  })
  it('a principal has no payment or billing job, and still finds the Bill students page', () => {
    signIn('Principal')
    const { entries } = index()
    expect(titles(entries.filter((h) => h.kind === 'action'))).toEqual(expect.not.arrayContaining(['Take a payment', 'Bill students']))
    expect(entries.find((h) => h.title === 'Bill students')).toMatchObject({ kind: 'page', detail: 'Finance' })
  })
  it('a job that is also a page is one row', () => {
    signIn('Accountant')
    expect(index().entries.filter((h) => h.title === 'Bill students').map((h) => h.kind)).toEqual(['action'])
  })
  it('a parent and a student have nothing to do for the school', () => {
    for (const role of ['Parent', 'Student']) {
      signIn(role)
      expect(index().entries.filter((h) => h.kind === 'action')).toEqual([])
    }
  })
  it('says the module a place or a job belongs to', () => {
    signIn('TenantAdmin')
    const { entries } = index()
    expect(entries.find((h) => h.title === 'Students')).toMatchObject({ detail: 'Academics', href: '/academics/students' })
    expect(entries.find((h) => h.title === 'Admit a student')).toMatchObject({ detail: 'Academics', kind: 'action' })
    expect(entries.find((h) => h.title === 'Calendar')?.detail).toBeUndefined()
  })
  it('shows no missing word', () => {
    for (const role of ['TenantAdmin', 'Principal', 'Teacher', 'Accountant', 'Nurse', 'Parent', 'Student']) {
      signIn(role)
      const { entries, first } = index()
      for (const h of [...entries, ...(first ? [first] : [])]) for (const text of [h.title, h.detail, h.say, h.next?.label, ...(h.words ?? [])]) expect(text ?? 'x').not.toMatch(/^(search|sidebar|phoneTabs|settings)[.:]/)
    }
  })
  it.each(['TenantAdmin', 'Principal', 'VicePrincipal', 'Teacher', 'Staff', 'Accountant', 'Nurse', 'Counselor', 'Parent', 'Student'])('offers %s Leave only as a leader or office staff', (role) => {
    signIn(role)
    const { entries, find } = index()
    const theirs = ['TenantAdmin', 'Principal', 'VicePrincipal', 'Staff']
    for (const hits of [entries, find('leave').hits]) expect(hits.some((h) => h.href === '/people/leave')).toBe(theirs.includes(role))
  })
  it('has nothing for someone who is not signed in', () => {
    state.user = null
    expect(index()).toMatchObject({ entries: [], first: null, jobs: [] })
  })
})

it('starts in the list a page is', () => {
  signIn('Accountant')
  state.path = '/finance/invoices'
  expect(index().scope).toEqual({ source: 'invoice', label: 'In invoices' })
  state.path = '/finance/accounts'
  expect(index().scope).toBeNull()
})

it('remembers what was opened, at once', () => {
  signIn('TenantAdmin')
  localStorage.clear()
  const { result } = renderHook(() => useSearchIndex(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider> })
  act(() => result.current.remember({ key: 'student:1', kind: 'student', title: 'Ethan Carter', href: '/academics/students/1' }))
  expect(titles(result.current.recent)).toEqual(['Ethan Carter'])
  expect(titles(result.current.find('eth').recent)).toEqual(['Ethan Carter'])
})
