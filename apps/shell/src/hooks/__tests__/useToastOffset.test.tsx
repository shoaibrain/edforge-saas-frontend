/// <reference types="@testing-library/jest-dom" />
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRef } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { useToastOffset } from '../useToastOffset'
import { TOAST_BOTTOM_BARE } from '../../lib/toast-offset'
import { resetViewport, setDesktop, setLandscapePhone, setPhone } from '../../../../../test-utils/phone'

vi.mock('@tanstack/react-router', () => ({ useRouterState: () => '/academics/classrooms/1' }))

function Probe() {
  const box = useRef<HTMLDivElement>(null)
  const offset = useToastOffset(box)
  return (
    <div ref={box}>
      <output>{offset ? offset.bottom : 'toaster default'}</output>
    </div>
  )
}

function dockAt(top: number, height: number) {
  const dock = document.createElement('div')
  dock.setAttribute('data-dock', 'pushed')
  const rect = { top, height, bottom: top + height, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}) } as DOMRect
  dock.getBoundingClientRect = () => rect
  dock.getClientRects = () => [rect] as unknown as DOMRectList
  document.body.append(dock)
  return dock
}

afterEach(() => {
  resetViewport()
  document.body.innerHTML = ''
})

describe('useToastOffset (SH-6)', () => {
  it('upright, lifts toasts above the dock', async () => {
    setPhone()
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
    dockAt(758, 86)
    render(<Probe />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('102px'))
  })

  it('upright with no dock or bar, clears the home indicator', async () => {
    setPhone()
    render(<Probe />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(TOAST_BOTTOM_BARE))
  })

  it('leaves the toaster its own offsets on a phone on its side and on a desktop', () => {
    setLandscapePhone()
    const { unmount } = render(<Probe />)
    expect(screen.getByRole('status')).toHaveTextContent('toaster default')
    unmount()
    setDesktop()
    render(<Probe />)
    expect(screen.getByRole('status')).toHaveTextContent('toaster default')
  })
})
