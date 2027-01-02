/**
 * pdf.js, fetched the first time a paper is shown. The legacy build keeps older
 * iPads and phones working. The worker is served from our own origin.
 */
export async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString()
  return pdfjs
}
