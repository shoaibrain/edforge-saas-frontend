/** Puts a file at the address the server gave for it. */
/** Storage refused the file, or the connection dropped (no status). */
export class DocumentUploadError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Storage refused the file (${status})` : 'The file did not reach storage')
    this.name = 'DocumentUploadError'
  }
}

/** The signed address carries its own permission, so this never goes through the API client. */
export async function store(uploadUrl: string, file: File, onProgress?: (percent: number) => void): Promise<void> {
  if (onProgress) return storeCounting(uploadUrl, file, onProgress)
  const response = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } }).catch(() => undefined)
  if (!response?.ok) throw new DocumentUploadError(response?.status)
}

/** The same PUT, saying how far it has got: fetch can't report an upload, XMLHttpRequest can. */
function storeCounting(uploadUrl: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', uploadUrl)
    request.setRequestHeader('Content-Type', file.type)
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.floor((e.loaded / e.total) * 100))
    }
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : reject(new DocumentUploadError(request.status)))
    request.onerror = request.onabort = request.ontimeout = () => reject(new DocumentUploadError())
    request.send(file)
  })
}
