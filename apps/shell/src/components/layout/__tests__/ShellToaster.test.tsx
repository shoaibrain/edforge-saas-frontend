/** The app's toaster takes the appearance on screen. */
import { act, render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it } from 'vitest'
import { useThemeStore } from '../../../stores/theme.store'
import { ShellToaster } from '../ShellToaster'

const list = () => document.querySelector('[data-sonner-toaster]')

describe('ShellToaster', () => {
  afterEach(() => act(() => useThemeStore.setState({ resolvedTheme: 'light' })))

  it('draws toasts in the appearance on screen, and follows it when it changes', async () => {
    useThemeStore.setState({ resolvedTheme: 'dark' })
    render(<ShellToaster />)
    act(() => {
      toast('Saved')
    })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(list()).toHaveAttribute('data-theme', 'dark')

    act(() => useThemeStore.setState({ resolvedTheme: 'light' }))
    expect(list()).toHaveAttribute('data-theme', 'light')
  })
})
