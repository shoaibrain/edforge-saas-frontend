/**
 * A stand-in for the browser's XMLHttpRequest, for the presigned PUT: it
 * records each request, reports half then all of the bytes, and answers
 * with `FakeXhr.status` (0 is a dropped connection).
 */
export class FakeXhr {
  static sent: FakeXhr[] = []
  static status = 200

  static reset(status = 200) {
    FakeXhr.sent = []
    FakeXhr.status = status
  }

  method = ''
  url = ''
  headers: Record<string, string> = {}
  body: unknown = null
  status = 0
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null

  open(method: string, url: string) {
    this.method = method
    this.url = url
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }

  send(body: unknown) {
    this.body = body
    FakeXhr.sent.push(this)
    setTimeout(() => {
      this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 })
      this.upload.onprogress?.({ lengthComputable: true, loaded: 100, total: 100 })
      this.status = FakeXhr.status
      if (this.status === 0) this.onerror?.()
      else this.onload?.()
    }, 0)
  }
}

export function fileOf(name: string, type: string, size = 1024): File {
  return new File([new Uint8Array(size)], name, { type })
}
