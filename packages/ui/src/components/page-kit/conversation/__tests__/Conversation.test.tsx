import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import {
  ConversationComposer,
  ConversationList,
  ConversationRow,
  ConversationSplit,
  ConversationThread,
  type ConversationDay,
  type ConversationFace,
} from '..'

const daniel: ConversationFace = { id: 'do', name: 'Daniel Okafor' }
const ryan: ConversationFace = { id: 'rd', name: 'Ryan Doyle' }
const claire: ConversationFace = { id: 'cg', name: 'Claire Greene' }
const dominic: ConversationFace = { id: 'dc', name: 'Dominic Cooper' }

const days: ConversationDay[] = [
  {
    id: 'today',
    lead: 'Today',
    date: 'Wednesday, Feb 10',
    messages: [
      { id: '1', from: daniel, at: '9:40 AM', text: 'Winter term scores for Grade 11 are due Friday, Feb 26.' },
      { id: '2', from: daniel, at: '9:41 AM', text: 'Report cards go home before March.', readBy: [ryan] },
      { id: '3', from: claire, mine: true, at: '10:06 AM', text: 'Unit test scores are in for 11 A.', replyTo: { name: 'Daniel', text: 'Winter term scores…' } },
      { id: '4', from: daniel, at: '10:42 AM', text: 'Booked.', readBy: [dominic, ryan] },
    ],
  },
]

beforeAll(() => {
  initI18n()
})
afterEach(() => resetViewport())

describe('Conversation kit', () => {
  it('a row names its unread count, marks the open one and opens on a tap', () => {
    setDesktop()
    const onOpen = vi.fn()
    render(
      <ConversationList title="Colleagues" summary="2 unread in one conversation · As of 10:48 AM">
        <ConversationRow title="Conferences · Feb 24" at="10:20 AM" preview="Nathan: I'll put the room list at the gate." faces={[ryan, daniel]} unread={2} label="Conferences · Feb 24, 2 unread" onOpen={onOpen} />
        <ConversationRow title="Grade 11 teachers" at="10:42 AM" preview="Daniel: Booked." faces={[daniel, ryan]} open label="Grade 11 teachers" />
      </ConversationList>,
    )
    expect(screen.getByRole('heading', { name: 'Colleagues' })).toBeInTheDocument()
    const first = screen.getByRole('link', { name: 'Conferences · Feb 24, 2 unread' })
    expect(within(first).getByText('2 unread')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Grade 11 teachers' })).toHaveAttribute('aria-current', 'true')
    fireEvent.click(first)
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('the thread reads as a transcript: you, a quoted reply, one name per run, and faces where each person stopped reading', () => {
    setDesktop()
    const onReply = vi.fn()
    render(<ConversationThread title="Grade 11 teachers" sub="6 people" members={[daniel, ryan]} days={days} onReply={onReply} />)
    expect(screen.getByText('You')).toBeInTheDocument()
    expect(screen.getAllByText('Daniel Okafor')).toHaveLength(2)
    expect(screen.getByText('Winter term scores…')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Read up to here by Ryan Doyle' })).toHaveTextContent('Read up to here')
    expect(screen.getByRole('img', { name: 'Read up to here by Dominic Cooper, Ryan Doyle' })).toHaveTextContent('Read by')
    fireEvent.click(screen.getAllByRole('button', { name: 'Reply to Daniel Okafor' })[0])
    expect(onReply).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }))
  })

  it('a read-only thread has no reply buttons and no message box', () => {
    setDesktop()
    render(<ConversationThread title="Ava Brooks" days={days} />)
    expect(screen.queryByRole('button', { name: /Reply to/ })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('a message written offline waits in place, and one that failed says so beside Try again (FR-4)', () => {
    setDesktop()
    const onRetry = vi.fn()
    const mine = [
      ...days[0].messages,
      { id: 'q', from: claire, mine: true, at: '10:47 AM', text: 'I will bring the papers.', status: 'queued' as const },
      { id: 'f', from: claire, mine: true, at: '10:48 AM', text: 'And the seating plan.', status: 'failed' as const },
    ]
    render(<ConversationThread title="Grade 11 teachers" days={[{ ...days[0], messages: mine }]} onReply={() => {}} onRetry={onRetry} />)
    expect(screen.getByText("Sends when you're back online")).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent("Didn't send.")
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ id: 'f' }))
    expect(screen.getAllByRole('button', { name: /Reply to/ })).toHaveLength(4)
    expect(screen.getByRole('img', { name: 'Read up to here by Dominic Cooper, Ryan Doyle' })).toHaveTextContent('Read by')
  })

  it('on a phone the thread opens at the newest message in the page scroller, and at the top when asked', () => {
    setPhone()
    const main = document.createElement('div')
    main.id = 'main-content'
    document.body.appendChild(main)
    Object.defineProperty(main, 'scrollHeight', { configurable: true, value: 1091 })
    const { unmount } = render(<ConversationThread title="Grade 11 teachers" days={days} />, { container: main.appendChild(document.createElement('div')) })
    expect(main.scrollTop).toBe(1091)
    unmount()
    render(<ConversationThread title="Grade 11 teachers" days={days} openAt="top" />, { container: main.appendChild(document.createElement('div')) })
    expect(main.scrollTop).toBe(0)
    main.remove()
  })

  it('the message box names who it goes to, sends on Enter on a desktop and only with words in it', () => {
    setDesktop()
    const onSend = vi.fn()
    const onStop = vi.fn()
    function Box() {
      const [value, setValue] = useState('')
      return <ConversationComposer to="Grade 11 teachers" value={value} onChange={setValue} onSend={onSend} replying={{ name: 'Daniel', text: 'Booked.', onStop }} />
    }
    render(<Box />)
    const field = screen.getByRole('textbox', { name: 'Message Grade 11 teachers' })
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(send)
    expect(onSend).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: 'Thank you, that helps.' } })
    expect(send).not.toHaveAttribute('aria-disabled')
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onSend).toHaveBeenCalledOnce()
    expect(screen.getByText(/Replying to/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stop replying' }))
    expect(onStop).toHaveBeenCalledOnce()
  })

  it('on a phone a row pushes the thread, its box takes the foot with Back beside it, and Back shows the list again', () => {
    setPhone()
    function Page() {
      const [open, setOpen] = useState(false)
      return (
        <ConversationSplit
          threadOpen={open}
          list={
            <ConversationList title="Colleagues">
              <ConversationRow title="Grade 11 teachers" at="10:42 AM" preview="Daniel: Booked." faces={[daniel, ryan]} label="Grade 11 teachers" onOpen={() => setOpen(true)} />
            </ConversationList>
          }
          thread={
            <ConversationThread
              title="Grade 11 teachers"
              days={days}
              foot={<ConversationComposer to="Grade 11 teachers" value="" onChange={() => {}} onSend={() => {}} back={{ label: 'Back', onPress: () => setOpen(false) }} />}
            />
          }
        />
      )
    }
    render(<Page />)
    expect(screen.queryByRole('heading', { name: 'Colleagues' })).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Grade 11 teachers' }))
    expect(screen.getByRole('heading', { name: 'Grade 11 teachers' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Grade 11 teachers', hidden: true }).closest('[hidden]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('link', { name: 'Grade 11 teachers' })).toBeVisible()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
