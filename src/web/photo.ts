// Ein Foto vom Handy klein rechnen, höchstens 300 KB. Dabei fallen Ort und Kameradaten heraus.
const MAX = 290_000

export async function shrink(file: Blob): Promise<Blob> {
  const source = await createImageBitmap(file).catch(() => { throw new Error('Dieses Bild kann ich nicht lesen. Ein Foto als JPG oder PNG klappt.') })
  for (const [side, quality] of [[1200, 0.8], [1200, 0.6], [900, 0.6], [700, 0.5], [500, 0.4]] as const) {
    const scale = Math.min(1, side / Math.max(source.width, source.height)), canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(source.width * scale)); canvas.height = Math.max(1, Math.round(source.height * scale))
    const c = canvas.getContext('2d')!
    c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.drawImage(source, 0, 0, canvas.width, canvas.height) // Durchsichtiges würde sonst schwarz
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
    if (small && small.size <= MAX) return small
  }
  throw new Error('Das Bild ist zu groß.')
}
