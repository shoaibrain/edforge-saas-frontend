/**
 * The academics service's file upload, shared by student documents and
 * classwork files: announce the file (the server keeps it pending and signs a
 * PUT URL), PUT the bytes straight to storage, then confirm, which the server
 * checks against the announced type and size before the file is listed.
 *
 * The PUT goes through XMLHttpRequest, not the API client: the signed URL
 * carries its own authorization, and fetch reports no upload progress.
 */

export type UploadStage = 'announcing' | 'uploading' | 'confirming'

export interface UploadProgress {
  stage: UploadStage
  /** 0–100 while uploading; 0 before, 100 after. */
  percent: number
}

export type FileProblem = 'empty' | 'type' | 'size'

/** Why the server would refuse this file, checked before anything is sent. */
export function fileProblem(file: File, types: readonly string[], maxBytes: number): FileProblem | null {
  if (file.size === 0) return 'empty'
  if (!types.includes(file.type)) return 'type'
  if (file.size > maxBytes) return 'size'
  return null
}

/** Storage refused the bytes, or the connection dropped (status 0). */
export class StorageUploadError extends Error {
  constructor(readonly status: number) {
    super(status ? `Storage refused the upload (${status})` : 'The upload did not reach storage')
    this.name = 'StorageUploadError'
  }
}

/** PUT a file to a presigned URL with the Content-Type it was signed for. */
export function putFile(url: string, file: File, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', file.type)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new StorageUploadError(xhr.status)))
    xhr.onerror = () => reject(new StorageUploadError(0))
    xhr.onabort = () => reject(new StorageUploadError(0))
    xhr.send(file)
  })
}

export interface PresignedSteps<A, C> {
  announce: () => Promise<A>
  /** Undefined when nothing needs uploading. */
  uploadUrl: (announced: A) => string | undefined
  confirm: (announced: A) => Promise<C>
  /** Takes the pending record back when the upload or the confirm fails. */
  discard?: (announced: A) => Promise<unknown>
}

export async function presignedUpload<A, C>(file: File, steps: PresignedSteps<A, C>, onProgress?: (p: UploadProgress) => void): Promise<C> {
  onProgress?.({ stage: 'announcing', percent: 0 })
  const announced = await steps.announce()
  try {
    const url = steps.uploadUrl(announced)
    if (url) {
      onProgress?.({ stage: 'uploading', percent: 0 })
      await putFile(url, file, (f) => onProgress?.({ stage: 'uploading', percent: Math.round(f * 100) }))
    }
    onProgress?.({ stage: 'confirming', percent: 100 })
    return await steps.confirm(announced)
  } catch (err) {
    await steps.discard?.(announced).catch(() => undefined)
    throw err
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
