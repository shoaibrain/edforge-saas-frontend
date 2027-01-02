import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentUploadError, store } from '../hooks/kinds/store'

/** Storage as the browser sees it: how far the PUT has got, then the answer. */
function storage(status: number) {
  const sent: { url?: string; headers: Record<string, string> } = { headers: {} }
  vi.stubGlobal(
    'XMLHttpRequest',
    class {
      status = status
      upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {}
      onload?: () => void
      open = (_method: string, url: string) => {
        sent.url = url
      }
      setRequestHeader = (name: string, value: string) => {
        sent.headers[name] = value
      }
      send = () => {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 31, total: 50 })
        this.upload.onprogress?.({ lengthComputable: false, loaded: 40, total: 0 })
        this.onload?.()
      }
    },
  )
  return sent
}

describe('store, saying how far it has got', () => {
  afterEach(() => vi.unstubAllGlobals())
  const file = new File(['x'], 'note.pdf', { type: 'application/pdf' })

  it('reports the share sent, only when the browser knows it', async () => {
    const sent = storage(200)
    const progress = vi.fn()
    await store('https://storage.test/put', file, { onProgress: progress })
    expect(progress.mock.calls).toEqual([[62]])
    expect(sent).toEqual({ url: 'https://storage.test/put', headers: { 'Content-Type': 'application/pdf' } })
  })

  it('fails with the status storage answered', async () => {
    storage(403)
    await expect(store('https://storage.test/put', file, { onProgress: () => {} })).rejects.toEqual(new DocumentUploadError(403))
  })
})
