/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { UserPlus } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import { getPageActions, getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import { AcademicsPage } from '../AcademicsPage'

const TOUCH = '(hover: none) and (pointer: coarse)'

/** The kit's iPad: 1180 × 820, touch and no hover. */
function setIpad() {
  setDesktop({ width: 1180, height: 820 })
  const answer = window.matchMedia
  window.matchMedia = ((query: string) => {
    const m = answer(query)
    return query === TOUCH ? { ...m, matches: true } : m
  }) as typeof window.matchMedia
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => resetViewport())

const admit = vi.fn()
const page = (props: Partial<Parameters<typeof AcademicsPage>[0]> = {}) =>
  render(
    <AcademicsPage title="Students" sub="438 students" action={{ label: 'Admit', icon: UserPlus, onPress: admit }} {...props}>
      <p>rows</p>
    </AcademicsPage>,
  )

describe('AcademicsPage: the title and the one action in the kit’s places', () => {
  it('desktop: the title row in the page, the line under it, the action at its end', () => {
    setDesktop({ width: 1440, height: 900 })
    page()
    expect(screen.getByRole('heading', { level: 1, name: 'Students' })).toBeInTheDocument()
    expect(screen.getByText('438 students')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Admit' }))
    expect(admit).toHaveBeenCalledTimes(1)
    expect(screen.getByText('rows')).toBeInTheDocument()
    expect(getPhoneChrome()).toBeNull()
  })

  it('iPad: the action goes to the shell’s head from the first frame; the title row stays in the page', () => {
    setIpad()
    const { unmount } = page()
    expect(screen.getByRole('heading', { level: 1, name: 'Students' })).toBeInTheDocument()
    expect(screen.getByText('438 students')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Admit' })).toBeNull()
    expect(getPageActions()).toMatchObject({ ipadAtRest: true, actions: [{ label: 'Admit', kind: 'filled' }] })
    expect(getPhoneChrome()).toBeNull()
    unmount()
    expect(getPageActions()).toBeNull()
  })

  it('desktop: the page head keeps the actions, the plain one before the filled one', () => {
    setDesktop({ width: 1440, height: 900 })
    page({ secondary: { label: 'Import', onPress: vi.fn() } })
    const buttons = screen.getAllByRole('button').map((b) => b.textContent)
    expect(buttons).toEqual(['Import', 'Admit'])
  })

  it('upright phone: a root page hands its actions to the shell’s bar and keeps its line in the page', () => {
    setPhone()
    const { unmount } = page({ secondary: { label: 'Import', onPress: vi.fn() }, action: { label: 'Admit a student', short: 'Admit', onPress: admit } })
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Students' })
    expect(getPhoneChrome()?.primaryAction).toBeUndefined()
    expect(getPageActions()?.actions.map((a) => [a.label, a.kind])).toEqual([
      ['Import', 'plain'],
      ['Admit a student', 'filled'],
    ])
    expect(getPageActions()?.actions[1].short).toBe('Admit')
    expect(screen.queryByRole('button', { name: /Admit/ })).toBeNull()
    expect(screen.getByText('438 students')).toBeInTheDocument()
    unmount()
    expect(getPhoneChrome()).toBeNull()
    expect(getPageActions()).toBeNull()
  })

  it('upright phone: a pushed page puts its action in the dock, not the bar', () => {
    setPhone()
    page({ kind: 'pushed', back: { label: 'Academics', href: '/academics' } })
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', primaryAction: { label: 'Admit' } })
    expect(getPageActions()).toBeNull()
  })

  it('iPad: a pushed page hands its back to the head’s pill and its action to the dock, not its own head', () => {
    setIpad()
    const onBack = vi.fn()
    const { unmount } = page({ kind: 'pushed', title: 'Curriculum', back: { label: 'Academics', href: '/academics', onPress: onBack }, action: { label: 'Add a course', onPress: admit } })
    expect(screen.getByRole('heading', { level: 1, name: 'Curriculum' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a course' })).toBeNull()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', pageBack: { label: 'Academics' }, primaryAction: { label: 'Add a course' } })
    expect(getPageActions()).toBeNull()
    unmount()
    expect(getPhoneChrome()).toBeNull()
  })

  it('desktop: a pushed page keeps its action in its head and publishes nothing', () => {
    setDesktop({ width: 1440, height: 900 })
    page({ kind: 'pushed', back: { label: 'Academics', href: '/academics' } })
    expect(screen.getByRole('button', { name: 'Admit' })).toBeInTheDocument()
    expect(getPhoneChrome()).toBeNull()
  })

  it('a blocked action says why beside it on wide screens', () => {
    setDesktop({ width: 1440, height: 900 })
    page({ action: { label: 'Publish', onPress: admit, enabled: false, reason: 'Marks are still coming in' } })
    const button = screen.getByRole('button', { name: 'Publish' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription('Marks are still coming in')
  })

  it('a record that draws its own heading keeps one h1, for screen readers', () => {
    setDesktop({ width: 1440, height: 900 })
    page({ titleHidden: true, action: undefined })
    expect(screen.getByRole('heading', { level: 1, name: 'Students' })).toHaveClass('sr-only')
    expect(screen.queryByText('438 students')).toBeNull()
  })

  it('error and loading take the content’s place', () => {
    setDesktop({ width: 1440, height: 900 })
    const retry = vi.fn()
    const { rerender } = page({ state: 'error', onRetry: retry, errorTitle: 'Students couldn’t load' })
    expect(screen.queryByText('rows')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
    rerender(
      <AcademicsPage title="Students" state="loading">
        <p>rows</p>
      </AcademicsPage>,
    )
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByText('rows')).toBeNull()
  })
})
