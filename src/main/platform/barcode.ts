import { app, BrowserWindow } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'

/**
 * Reads barcodes locally, without any service or extra software: Chromium's BarcodeDetector,
 * which on macOS uses the system's Vision framework. It only exists in a page (a secure one),
 * so a hidden window with an empty local page does the reading. Where the engine has no
 * detector (Linux), nothing is found and callers carry on without a barcode.
 */
let reader: Promise<BrowserWindow | null> | undefined

async function openReader(): Promise<BrowserWindow | null> {
  const page = join(app.getPath('userData'), 'barcode-reader.html')
  await fs.writeFile(page, '<!doctype html><html><body></body></html>')
  const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
  await window.loadFile(page)
  const available = (await window.webContents.executeJavaScript(
    `'BarcodeDetector' in window`
  )) as boolean
  if (available) return window
  window.destroy()
  return null
}

/** The product barcodes (EAN/UPC) found in a JPEG, as their digit strings; empty if none. */
export async function readProductBarcodes(jpeg: Buffer): Promise<string[]> {
  reader ??= openReader()
  const window = await reader
  if (!window || window.isDestroyed()) return []
  const dataUrl = `data:image/jpeg;base64,${jpeg.toString('base64')}`
  return (await window.webContents.executeJavaScript(`(async () => {
    const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
    const supported = await BarcodeDetector.getSupportedFormats()
    const formats = wanted.filter((format) => supported.includes(format))
    if (formats.length === 0) return []
    const bitmap = await createImageBitmap(await (await fetch(${JSON.stringify(dataUrl)})).blob())
    const codes = await new BarcodeDetector({ formats }).detect(bitmap)
    bitmap.close()
    return codes.map((code) => code.rawValue)
  })()`)) as string[]
}
