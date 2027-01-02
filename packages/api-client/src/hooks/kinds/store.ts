/** Puts a file at the address the server gave for it. */
/** Storage refused the file, or the connection dropped (no status). */
export class DocumentUploadError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Storage refused the file (${status})` : 'The file did not reach storage')
    this.name = 'DocumentUploadError'
  }
}

export interface StoreOptions {
  /** How much has gone, 0 to 100. */
  onProgress?: (pct: number) => void
  /** Stops the sending; the promise then fails. */
  signal?: AbortSignal
}

/** The signed address carries its own permission, so this never goes through the API client. */
export async function store(uploadUrl: string, file: File, { onProgress, signal }: StoreOptions = {}): Promise<void> {
  if (onProgress) return storeWithProgress(uploadUrl, file, onProgress, signal)
  const response = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type }, signal }).catch(() => undefined)
  if (!response?.ok) throw new DocumentUploadError(response?.status)
}

/** fetch can't say how much of a body has gone; XMLHttpRequest can. */
function storeWithProgress(uploadUrl: string, file: File, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    const stop = () => request.abort()
    const lost = () => reject(new DocumentUploadError())
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : reject(new DocumentUploadError(request.status)))
    request.onerror = lost
    request.onabort = lost
    request.onloadend = () => signal?.removeEventListener('abort', stop)
    request.open('PUT', uploadUrl)
    request.setRequestHeader('Content-Type', file.type)
    signal?.addEventListener('abort', stop)
    if (signal?.aborted) return lost()
    request.send(file)
  })
}
