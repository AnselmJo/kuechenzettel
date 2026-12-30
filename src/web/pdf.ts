/// <reference types="vite/client" />
// Text aus einem PDF, gelesen auf dem Handy. Das Lesegerät ist groß und wird erst geladen, wenn jemand ein PDF wählt.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { pageText, type Piece } from '../core/pdf.ts'

const PAGES = 20
export async function readPdf(file: Blob): Promise<string> {
  GlobalWorkerOptions.workerSrc = worker
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false, disableFontFace: true, verbosity: 0 })
  try {
    const doc = await task.promise, pages: string[] = []
    for (let n = 1; n <= Math.min(doc.numPages, PAGES); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent()
      pages.push(pageText(items.flatMap((i): Piece[] => ('str' in i ? [{ str: i.str, x: i.transform[4] as number, y: i.transform[5] as number, width: i.width, size: i.height || 10 }] : []))))
    }
    return pages.filter(Boolean).join('\n')
  } finally { await task.destroy() }
}
