import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { AccessFallback } from '../AccessFallback'
import { academicsScreen } from '../academics-screen'

const shell = { profileLoadFailed: false, retryProfileLoad: vi.fn() }
const store = vi.hoisted(() => ({ pathname: '/finance/payments' }))

vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: store.pathname } }),
}))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => shell }))
vi.mock('../../../hooks/useSchoolZone', () => ({ useSchoolZone: () => ({ zone: undefined, unread: false }) }))
vi.mock('../../../pages/v2/today/useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))

afterEach(() => {
  cleanup()
  shell.profileLoadFailed = false
  shell.retryProfileLoad.mockReset()
  store.pathname = '/finance/payments'
})

describe('AccessFallback', () => {
  it('names the area, who can grant it and one way back when the gate refused', () => {
    render(<AccessFallback area="finance" />)
    expect(screen.getByRole('heading', { name: 'accessDenied.finance' })).toBeInTheDocument()
    expect(screen.getByText('accessDenied.who')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to Today/ })).toHaveAttribute('href', '/home')
  })

  it('names the reviewed Academics screen a parent tried to open, as the review words it', () => {
    store.pathname = '/academics/students'
    render(<AccessFallback area="academics" />)
    expect(screen.getByRole('heading', { name: 'accessDenied.screens.students.title' })).toBeInTheDocument()
    expect(screen.getByText('accessDenied.screens.students.who')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'accessDenied.screens.students.page' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'accessDenied.screens.students.title' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to Today/ })).toHaveAttribute('href', '/home')
    cleanup()
    store.pathname = '/academics/exams'
    render(<AccessFallback area="academics" />)
    expect(screen.getByRole('heading', { name: 'accessDenied.screens.exams.title' })).toBeInTheDocument()
  })

  it('maps each Academics path to its reviewed screen', () => {
    expect(academicsScreen('/academics')).toBe('overview')
    expect(academicsScreen('/academics/')).toBe('overview')
    expect(academicsScreen('/academics/students')).toBe('students')
    expect(academicsScreen('/academics/students/s-1')).toBe('students')
    expect(academicsScreen('/academics/students/new')).toBe('admit')
    expect(academicsScreen('/academics/students/import')).toBe('import')
    expect(academicsScreen('/academics/classrooms')).toBe('classes')
    expect(academicsScreen('/academics/classrooms/sec-1')).toBe('classroom')
    expect(academicsScreen('/academics/exams')).toBe('exams')
    expect(academicsScreen('/academics/exams/new')).toBe('examsNew')
    expect(academicsScreen('/academics/exams/plan')).toBe('examsNew')
    expect(academicsScreen('/academics/exams/e-1/edit')).toBe('exam')
    expect(academicsScreen('/academics/curriculum/c-1')).toBe('curriculum')
    expect(academicsScreen('/academics/library')).toBeNull()
    expect(academicsScreen('/finance/payments')).toBeNull()
  })

  it('goes back through the app router, without reloading the page', () => {
    const heard = vi.fn((e: Event) => e.preventDefault())
    window.addEventListener('edforge:navigate', heard)
    render(<AccessFallback area="finance" />)
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    screen.getByRole('link', { name: /Back to Today/ }).dispatchEvent(click)
    window.removeEventListener('edforge:navigate', heard)
    expect(click.defaultPrevented).toBe(true)
    expect((heard.mock.calls[0]![0] as CustomEvent<{ to: string }>).detail.to).toBe('/home')
  })

  it('offers a retry, not no-access, when the profile failed to load', () => {
    shell.profileLoadFailed = true
    render(<AccessFallback area="academics" />)
    expect(screen.queryByRole('heading', { name: 'accessDenied.academics' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'profileLoad.title' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /profileLoad.retry/ }))
    expect(shell.retryProfileLoad).toHaveBeenCalledTimes(1)
  })
})
