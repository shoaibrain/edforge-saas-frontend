/**
 * A screen's actions in the shell's top bar (FS-7): every device publishes;
 * the page learns whether the bar shows them at rest, so it leaves them out
 * of its own head. A pushed frame publishes none (its own bar and the dock
 * carry its actions).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'
import { MobilePageFrame, usePageActions, type BarAction } from '..'
import { resetViewport, setDesktop, setLandscapePhone, setPhone, setTablet } from '../../../../../../test-utils/phone'

const touch = (on: boolean) => {
  const base = window.matchMedia
  window.matchMedia = ((q: string) => (q === '(hover: none) and (pointer: coarse)' ? { ...base(q), matches: on } : base(q))) as typeof window.matchMedia
}

const admit: BarAction = { label: 'Admit a student', short: 'Admit', kind: 'filled', onPress: vi.fn() }

function Page({ actions, ipadAtRest }: { actions: BarAction[] | null; ipadAtRest?: boolean }) {
  const inBar = usePageActions(actions, { ipadAtRest })
  return <p>{inBar ? 'in the bar' : 'in the page'}</p>
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => resetViewport())

describe('usePageActions', () => {
  it('publishes while mounted and lets go when the screen goes', () => {
    setDesktop()
    const { unmount } = render(<Page actions={[admit]} />)
    expect(getPageActions()?.actions[0].label).toBe('Admit a student')
    unmount()
    expect(getPageActions()).toBeNull()
  })

  it('a phone’s bar shows them at rest', () => {
    setPhone()
    render(<Page actions={[admit]} />)
    expect(screen.getByText('in the bar')).toBeInTheDocument()
  })

  it('a desktop keeps them in the page head, ipadAtRest or not', () => {
    setDesktop()
    render(<Page actions={[admit]} ipadAtRest />)
    expect(screen.getByText('in the page')).toBeInTheDocument()
  })

  it('a tablet in the hand: in the head at rest only with ipadAtRest', () => {
    setTablet()
    touch(true)
    const { rerender } = render(<Page actions={[admit]} />)
    expect(screen.getByText('in the page')).toBeInTheDocument()
    rerender(<Page actions={[admit]} ipadAtRest />)
    expect(screen.getByText('in the bar')).toBeInTheDocument()
    expect(getPageActions()?.ipadAtRest).toBe(true)
  })

  it('no actions: nothing published, the page keeps its own', () => {
    setPhone()
    render(<Page actions={null} />)
    expect(getPageActions()).toBeNull()
    expect(screen.getByText('in the page')).toBeInTheDocument()
  })
})

describe('MobilePageFrame barActions', () => {
  it('a root screen publishes them and, on a phone, leaves out its own trailing control', () => {
    setLandscapePhone()
    render(
      <MobilePageFrame title="Students" barActions={[admit]} trailing={<button type="button">Old add</button>}>
        <p>rows</p>
      </MobilePageFrame>,
    )
    expect(getPageActions()?.actions[0].short).toBe('Admit')
    expect(screen.queryByRole('button', { name: 'Old add' })).not.toBeInTheDocument()
  })

  it('a pushed screen publishes none', () => {
    setPhone()
    render(
      <MobilePageFrame title="Class 7 B" chrome="pushed" back={{ label: 'Classes', href: '/classes' }} barActions={[admit]}>
        <p>rows</p>
      </MobilePageFrame>,
    )
    expect(getPageActions()).toBeNull()
  })
})
