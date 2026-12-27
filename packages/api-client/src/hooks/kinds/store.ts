/** Puts a file at the address the server gave for it. */
/** Storage refused the file, or the connection dropped (no status). */
export class DocumentUploadError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Storage refused the file (${status})` : 'The file did not reach storage')
    this.name = 'DocumentUploadError'
  }
}

/** The signed address carries its own permission, so this never goes through the API client. */
export async function store(uploadUrl: string, file: File): Promise<void> {
  const response = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } }).catch(() => undefined)
  if (!response?.ok) throw new DocumentUploadError(response?.status)
}
