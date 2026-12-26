import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useInAppLinks } from '../useInAppLinks'

function Page({ go }: { go: (href: string) => void }) {
  useInAppLinks(go)
  return (
    <>
      <a href="/academics/classrooms?tab=work">Give homework</a>
      <a href="/own" onClick={(e) => e.preventDefault()}>Own handler</a>
      <a href="https://example.org/x">Elsewhere</a>
      <a href="/report.pdf">A file</a>
      <a href="/calendar" target="_blank">New tab</a>
    </>
  )
}

const click = (name: string, init?: MouseEventInit) => fireEvent.click(screen.getByRole('link', { name }), init)

describe('useInAppLinks', () => {
  it('moves within the app on a plain click of a plain link', () => {
    const go = vi.fn()
    render(<Page go={go} />)
    expect(click('Give homework')).toBe(false)
    expect(go).toHaveBeenCalledWith('/academics/classrooms?tab=work')
  })

  it('leaves every other click to the browser or the link', () => {
    const go = vi.fn()
    render(<Page go={go} />)
    click('Give homework', { metaKey: true })
    click('Give homework', { ctrlKey: true })
    click('Give homework', { button: 1 })
    for (const name of ['Own handler', 'Elsewhere', 'A file', 'New tab']) click(name)
    expect(go).not.toHaveBeenCalled()
  })
})
