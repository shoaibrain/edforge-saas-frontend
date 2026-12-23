/**
 * Page states from the locked kit: save bar (changed, saving, save error,
 * offline, saved), the quiet offline line, read-only values and the lock line.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { NoAccess, OfflineLine, ReadOnlyLine, ReadOnlyValue, SaveBar, SaveBarRoom } from '../index'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(cleanup)

describe('SaveBar', () => {
  it('changed: the bold summary and its detail beside one filled button that names the result', () => {
    const save = vi.fn()
    render(<SaveBar state="changed" summary="2 changes" detail="Time zone, week starts" action="Save changes" onAction={save} />)
    const bar = document.querySelector('.ef-savebar')!
    expect(bar.querySelector('.sum b')).toHaveTextContent('2 changes')
    expect(bar.querySelector('.sum small')).toHaveTextContent('Time zone, week starts')
    expect(bar.querySelectorAll('.ef-sbtn.filled')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('saving: the button is busy with a spinner and refuses a second tap', () => {
    const save = vi.fn()
    render(<SaveBar state="saving" summary="2 changes" action="Save changes" busyLabel="Saving" onAction={save} />)
    const button = screen.getByRole('button', { name: 'Saving' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button.querySelector('.ef-spin')).not.toBeNull()
    fireEvent.click(button)
    expect(save).not.toHaveBeenCalled()
  })

  it('error: one danger line beside the button, and the button retries', () => {
    const save = vi.fn()
    render(<SaveBar state="error" action="Add section" error={{ what: "Couldn't add 7 C.", rest: 'Nothing was saved.' }} onAction={save} />)
    const line = screen.getByRole('alert')
    expect(line).toHaveClass('sum', 'sum-bad')
    expect(line.querySelector('b')).toHaveTextContent("Couldn't add 7 C.")
    expect(line).toHaveTextContent("Couldn't add 7 C. Nothing was saved.")
    expect(line.querySelector('svg')).toHaveClass('lucide-circle-alert')
    expect(line.parentElement).toBe(screen.getByRole('button', { name: 'Try again' }).parentElement)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('offline: says the change is kept on this device and names the button for later', () => {
    render(<SaveBar state="offline" action="Add event" offlineAction="Add when back online" onAction={() => undefined} />)
    expect(screen.getByRole('status')).toHaveTextContent("You're offline. It's kept on this device")
    expect(screen.getByRole('button', { name: 'Add when back online' })).toBeInTheDocument()
  })

  it('saved: the bar goes away, the room stays out of the reading order', () => {
    render(
      <>
        <SaveBar state="saved" action="Save changes" onAction={() => undefined} />
        <SaveBarRoom />
      </>,
    )
    expect(document.querySelector('.ef-savebar')).toBeNull()
    expect(document.querySelector('.ef-savebar-room')).toHaveAttribute('aria-hidden', 'true')
  })

  it('blocked: says what is missing and the filled button refuses the tap', () => {
    const add = vi.fn()
    render(<SaveBar state="changed" blocked="Give it a title to add it." action="Add event" onAction={add} />)
    expect(document.querySelector('.ef-savebar .sum')).toHaveTextContent('Give it a title to add it.')
    const button = screen.getByRole('button', { name: 'Add event' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button)
    expect(add).not.toHaveBeenCalled()
  })

  it('done alone: one filled button and nothing beside it', () => {
    render(<SaveBar state="changed" action="Done" onAction={() => undefined} />)
    const bar = document.querySelector('.ef-savebar')!
    expect(bar.children).toHaveLength(1)
    expect(bar.querySelector('.sum')).toBeNull()
  })

  it('a quiet button sits before the one filled button', () => {
    const draft = vi.fn()
    render(<SaveBar state="changed" summary="12 of 30 entered" action="Post scores" quiet={{ label: 'Save as draft', onPress: draft }} onAction={() => undefined} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.className)).toEqual(['ef-sbtn plain', 'ef-sbtn filled'])
    fireEvent.click(buttons[0])
    expect(draft).toHaveBeenCalledTimes(1)
  })

  it('carries the way out the touch frame moves in', () => {
    render(<SaveBar state="changed" summary="1 change" action="Save" onAction={() => undefined} lead={<button type="button">Cancel</button>} />)
    const bar = document.querySelector('.ef-savebar')!
    expect(bar.firstElementChild).toHaveTextContent('Cancel')
  })
})

describe('OfflineLine', () => {
  it('online: only the time it is as of', () => {
    render(<OfflineLine asOf="9:40 AM" />)
    expect(screen.getByText('As of 9:40 AM')).toBeInTheDocument()
  })

  it('offline: the quiet line with where changes wait', () => {
    render(<OfflineLine asOf="9:40 AM" offline />)
    expect(screen.getByRole('status')).toHaveTextContent('As of 9:40 AM · offline · changes save on this phone')
  })
})

describe('Read-only', () => {
  it('shows a value as text and the lock line that says who changes it', () => {
    render(
      <>
        <ReadOnlyValue>America/Denver</ReadOnlyValue>
        <ReadOnlyLine>An organization admin changes these. Ask Rachel Bennett.</ReadOnlyLine>
      </>,
    )
    expect(screen.getByText('America/Denver').tagName).toBe('B')
    const line = screen.getByText('An organization admin changes these. Ask Rachel Bennett.').closest('.ef-readonly')!
    expect(line.querySelector('svg')).toHaveClass('lucide-lock')
  })
})

describe('NoAccess', () => {
  it('draws the lock card with the kit sentence and a plain Back to Today', () => {
    render(<NoAccess />)
    expect(screen.getByRole('heading', { name: "You can't open this page" })).toBeInTheDocument()
    expect(screen.getByText('Ask your principal or an organization admin.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveClass('ef-sbtn', 'plain')
  })
})
