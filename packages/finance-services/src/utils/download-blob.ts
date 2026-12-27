/**
 * Saves a blob to the person's device as `filename`, through a temporary link.
 *
 * The link and its object URL are released as soon as the click returns, so
 * nothing is left waiting. A delayed cleanup can run after the page it belongs
 * to is gone (in tests, after `document` has closed).
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  try {
    a.click()
  } finally {
    a.remove()
    URL.revokeObjectURL(url)
  }
}
