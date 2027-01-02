// Sarah Carter's conversation with Ethan's teacher at Alder Ridge School, carrying files.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { SAMPLE_FILES, sampleScenarios } from '../../../../../../../test-utils/mocks/sample-school-scenarios'
import { sampleTalks } from '../../../../../../../test-utils/fixtures/sample-school/messages'
import { ThreadPane } from '../ThreadPane'
import { forgetAllUnsent } from '../unsent'
import { sizeOf } from '../Files'

const wait = { timeout: 8000 }
const talk = sampleTalks('parent').find((t) => t.conversation.lastMessagePreview.startsWith('Here is where the bus'))!
const me = talk.conversation.members[0]!.party
const when = { today: '2027-02-10', timeZone: 'America/Denver', language: 'en' }

function show(state = 'default') {
  server.use(...sampleSchoolHandlers({ persona: 'parent' }))
  server.use(...sampleScenarios[`final-conversations-attachments:${state}@parent`]!)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ThreadPane schoolId={talk.conversation.schoolId} conversation={talk.conversation} segment="teachers" role="Parent" me={`${me.kind}:${me.id}`} staff={false} when={when} onBack={() => undefined} />
    </QueryClientProvider>,
  )
}

const pick = (container: HTMLElement, ...files: File[]) => fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files } })
const pdf = (name = 'Signed trip form.pdf') => new File(['%PDF'], name, { type: 'application/pdf' })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => forgetAllUnsent())
afterEach(() => vi.restoreAllMocks())

describe('files in a conversation', () => {
  it('shows the school’s form as a row and the bus stop as a photo', async () => {
    show()
    expect(await screen.findByText('Museum trip form.pdf', undefined, wait)).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Photo: Bus stop at the gate\.jpg/ }, wait)).toBeInTheDocument()
  })

  it('says a file that is gone can’t be opened, and whom to ask', async () => {
    show('gone')
    expect(await screen.findByText(/can’t be opened any more\. Ask Paul/, undefined, wait)).toBeInTheDocument()
  })

  const row = () => screen.findByRole('button', { name: /Museum trip form\.pdf/ }, wait)
  const opened = () => {
    const tab = { opener: window, close: vi.fn(), location: { replace: vi.fn() }, document: { head: document.createElement('head') } }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    return tab
  }

  it('asks for a new link when a file is pressed, not the one read when the card appeared', async () => {
    show()
    const file = await row()
    server.use(http.get('/api/messages/conversations/:id/attachments/:file', () => HttpResponse.json({ ...SAMPLE_FILES[0], scan: 'clean', downloadUrl: 'https://files.example.test/fresh' })))
    const tab = opened()
    fireEvent.click(file)
    await waitFor(() => expect(tab.location.replace).toHaveBeenCalledWith('https://files.example.test/fresh'), wait)
    expect(tab.opener).toBeNull()
  })

  it('says a file couldn’t be opened, and lets it be pressed again', async () => {
    show()
    const file = await row()
    server.use(http.get('/api/messages/conversations/:id/attachments/:file', () => new HttpResponse(null, { status: 500 })))
    const tab = opened()
    fireEvent.click(file)
    expect((await screen.findAllByText('Couldn’t open this file. Press it to try again.', undefined, wait)).length).toBeGreaterThan(0)
    expect(tab.close).toHaveBeenCalled()
    expect(file).toBeEnabled()
  })

  it('says it is offline instead of opening an empty window', async () => {
    show()
    const file = await row()
    const open = vi.spyOn(window, 'open')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    fireEvent(window, new Event('offline'))
    fireEvent.click(file)
    expect((await screen.findAllByText('You’re offline. Open it when you’re back online.', undefined, wait)).length).toBeGreaterThan(0)
    expect(open).not.toHaveBeenCalled()
    // The queries listen for this too: the next test starts with a connection.
    vi.restoreAllMocks()
    fireEvent(window, new Event('online'))
  })

  it('holds Send until the check passes, then sends the file’s id', async () => {
    const sent: unknown[] = []
    const { container } = show()
    server.use(
      http.post('/api/messages/conversations/:id/messages', async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json({ seq: 4 })
      }),
    )
    const box = await screen.findByRole('textbox', undefined, wait)
    fireEvent.change(box, { target: { value: 'Here is the signed form.' } })
    pick(container, pdf())
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toHaveAttribute('aria-disabled', 'true')
    expect(await screen.findByText(/Ready ·/, undefined, wait)).toBeInTheDocument()
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled'))
    fireEvent.click(send)
    await waitFor(() => expect(sent).toHaveLength(1), wait)
    expect(sent[0]).toMatchObject({ text: 'Here is the signed form.', attachmentIds: ['f0000001-0000-4000-8000-000000000009'] })
  })

  it('keeps Send off for a file that didn’t pass, until it is removed', async () => {
    const { container } = show('rejected')
    fireEvent.change(await screen.findByRole('textbox', undefined, wait), { target: { value: 'Here it is.' } })
    pick(container, pdf('Scan 0412.pdf'))
    expect(await screen.findByText("Didn't pass the safety check", undefined, wait)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Scan 0412.pdf' }))
    expect(screen.getByRole('button', { name: 'Send' })).not.toHaveAttribute('aria-disabled')
  })

  it('takes three files at most, and only PDF, JPEG and PNG', async () => {
    const { container } = show('scanning')
    await screen.findByRole('textbox', undefined, wait)
    pick(container, new File(['x'], 'list.xlsx', { type: 'application/vnd.ms-excel' }), pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'))
    expect(screen.getByText('Only PDF, JPEG and PNG can be sent')).toBeInTheDocument()
    expect(screen.queryByText('c.pdf')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Attach a file: 3 is the most' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('writes sizes as people read them', () => {
    expect(sizeOf(212 * 1024, 'en')).toBe('212 KB')
    expect(sizeOf(SAMPLE_FILES[1]!.fileSize * 2, 'en')).toBe('1.6 MB')
  })
})
