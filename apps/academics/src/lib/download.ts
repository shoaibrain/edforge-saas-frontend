/**
 * File download helper: hands the person a file the app already holds.
 */

/** Hand the person a file the app already holds, such as a PDF an API call returned. */
export function saveFile(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob)

  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()

  document.body.removeChild(anchor)
  URL.revokeObjectURL(objectUrl)
}
