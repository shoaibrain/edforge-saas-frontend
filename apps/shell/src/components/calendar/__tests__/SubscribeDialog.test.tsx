import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { feedLink, webcalLink } from '../../../lib/calendar/feeds'
import { SubscribeDialog } from '../SubscribeDialog'

const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../lib/api', () => api)
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

const TOKEN = 'a'.repeat(43)
const refused = (code: string) => Object.assign(new Error('no'), { response: { status: 403, data: { code } } })

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <SubscribeDialog schoolId="s1" formatDay={(d) => `day ${d}`} onClose={vi.fn()} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.apiGet.mockReset()
  api.apiPost.mockReset()
  api.apiDelete.mockReset()
})
afterEach(cleanup)

describe('feed links (R4B-9)', () => {
  it('is the API base on this origin plus feedUrl, and refuses a path outside the contract', () => {
    expect(feedLink(`/calendar-feeds/${TOKEN}.ics`, 'https://app.example')).toBe(`https://app.example/api/calendar-feeds/${TOKEN}.ics`)
    expect(feedLink('/elsewhere.ics', 'https://app.example')).toBeNull()
    expect(webcalLink('https://app.example/api/x.ics')).toBe('webcal://app.example/api/x.ics')
  })
})

describe('SubscribeDialog (R4B-9)', () => {
  it('with no link, makes one and shows it once with Copy', async () => {
    api.apiGet.mockResolvedValue({ items: [] })
    api.apiPost.mockResolvedValue({ feedUrl: `/calendar-feeds/${TOKEN}.ics`, token: TOKEN })
    show()
    expect(await screen.findByText('subscribe.off')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'subscribe.make' }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/calendar-feeds', { schoolId: 's1' }))
    expect(await screen.findByDisplayValue(`${window.location.origin}/api/calendar-feeds/${TOKEN}.ics`)).toBeInTheDocument()
    expect(screen.getByText('subscribe.onceOnly')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'subscribe.copy' })).toBeInTheDocument()
  })

  it('with a link already on, never shows the token and offers a new link or Turn off', async () => {
    api.apiGet.mockResolvedValue({ items: [{ schoolId: 's1', createdAt: '2026-11-01T00:00:00Z', lastRotatedAt: null }] })
    api.apiDelete.mockResolvedValue(undefined)
    show()
    expect(await screen.findByText(/subscribe\.on:.*day 2026-11-01/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'subscribe.replace' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'subscribe.turnOff' }))
    await waitFor(() => expect(api.apiDelete).toHaveBeenCalledWith('/calendar-feeds', { params: { schoolId: 's1' } }))
  })

  it('tells a role that may not subscribe, by its code', async () => {
    api.apiGet.mockRejectedValue(refused('CALENDAR_FEED_FORBIDDEN'))
    show()
    expect(await screen.findByText('subscribe.forbidden')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'subscribe.make' })).toBeNull()
  })
})
