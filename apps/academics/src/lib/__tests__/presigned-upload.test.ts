import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeXhr, fileOf } from './fake-xhr'
import { StorageUploadError, fileProblem, formatFileSize, presignedUpload, type UploadProgress } from '../presigned-upload'

const PDF = fileOf('report.pdf', 'application/pdf', 2048)

describe('presignedUpload', () => {
  beforeEach(() => {
    FakeXhr.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('announces, PUTs the bytes with the signed Content-Type, reports progress, then confirms', async () => {
    const announce = vi.fn().mockResolvedValue({ id: 'doc-1', uploadUrl: 'https://storage.example/put?sig=1' })
    const confirm = vi.fn().mockResolvedValue({ id: 'doc-1', status: 'ready' })
    const discard = vi.fn()
    const seen: UploadProgress[] = []
    const out = await presignedUpload(PDF, { announce, uploadUrl: (a) => a.uploadUrl, confirm, discard }, (p) => seen.push(p))

    expect(out).toEqual({ id: 'doc-1', status: 'ready' })
    expect(FakeXhr.sent).toHaveLength(1)
    const [put] = FakeXhr.sent
    expect(put.method).toBe('PUT')
    expect(put.url).toBe('https://storage.example/put?sig=1')
    expect(put.headers).toEqual({ 'Content-Type': 'application/pdf' })
    expect(put.body).toBe(PDF)
    expect(confirm).toHaveBeenCalledWith({ id: 'doc-1', uploadUrl: 'https://storage.example/put?sig=1' })
    expect(discard).not.toHaveBeenCalled()
    expect(seen).toEqual([
      { stage: 'announcing', percent: 0 },
      { stage: 'uploading', percent: 0 },
      { stage: 'uploading', percent: 50 },
      { stage: 'uploading', percent: 100 },
      { stage: 'confirming', percent: 100 },
    ])
  })

  it('takes the pending record back when storage refuses the bytes, and says it was storage', async () => {
    FakeXhr.reset(403)
    const confirm = vi.fn()
    const discard = vi.fn().mockResolvedValue(undefined)
    const run = presignedUpload(PDF, { announce: async () => ({ uploadUrl: 'https://storage.example/put' }), uploadUrl: (a) => a.uploadUrl, confirm, discard })
    await expect(run).rejects.toBeInstanceOf(StorageUploadError)
    await expect(run).rejects.toMatchObject({ status: 403 })
    expect(confirm).not.toHaveBeenCalled()
    expect(discard).toHaveBeenCalledTimes(1)
  })

  it('treats a dropped connection as a storage failure', async () => {
    FakeXhr.reset(0)
    await expect(presignedUpload(PDF, { announce: async () => ({ uploadUrl: 'https://storage.example/put' }), uploadUrl: (a) => a.uploadUrl, confirm: vi.fn() })).rejects.toMatchObject({ status: 0 })
  })

  it('takes the record back when the confirm is refused, and keeps the refusal', async () => {
    const refusal = new Error('mismatch')
    const discard = vi.fn().mockRejectedValue(new Error('already gone'))
    await expect(presignedUpload(PDF, { announce: async () => ({ uploadUrl: 'https://storage.example/put' }), uploadUrl: (a) => a.uploadUrl, confirm: vi.fn().mockRejectedValue(refusal), discard })).rejects.toBe(refusal)
    expect(discard).toHaveBeenCalledTimes(1)
  })

  it('sends nothing to storage when the announce is refused', async () => {
    const refusal = new Error('disabled')
    const discard = vi.fn()
    await expect(presignedUpload(PDF, { announce: vi.fn().mockRejectedValue(refusal), uploadUrl: () => 'x', confirm: vi.fn(), discard })).rejects.toBe(refusal)
    expect(FakeXhr.sent).toHaveLength(0)
    expect(discard).not.toHaveBeenCalled()
  })

  it('skips the PUT when the server signs no URL', async () => {
    const confirm = vi.fn().mockResolvedValue('ok')
    await expect(presignedUpload(PDF, { announce: async () => ({}), uploadUrl: () => undefined, confirm })).resolves.toBe('ok')
    expect(FakeXhr.sent).toHaveLength(0)
  })
})

describe('fileProblem', () => {
  const types = ['application/pdf', 'image/png']
  it('refuses empty, unlisted and oversized files before anything is sent', () => {
    expect(fileProblem(fileOf('a.pdf', 'application/pdf', 0), types, 100)).toBe('empty')
    expect(fileProblem(fileOf('a.exe', 'application/x-msdownload', 10), types, 100)).toBe('type')
    expect(fileProblem(fileOf('a.png', 'image/png', 101), types, 100)).toBe('size')
    expect(fileProblem(fileOf('a.png', 'image/png', 100), types, 100)).toBeNull()
  })

  it('formats sizes in KB and MB', () => {
    expect(formatFileSize(300)).toBe('1 KB')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(5.5 * 1024 * 1024)).toBe('5.5 MB')
  })
})
