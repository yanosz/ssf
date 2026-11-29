import { BrowserWindow, app, dialog, shell } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { IPC } from '@shared/api'
import {
  KA_PICTURES_MAX,
  KA_POST_URL,
  kleinanzeigenAd,
  kleinanzeigenProblems,
  publishedAdId,
  type KleinanzeigenAd
} from '@shared/kleinanzeigen'
import { ebayPictures } from '@shared/pictureVariant'
import type { Offer, Picture } from '@shared/types'
import { renderEbayPicture } from './pictures/variants'
import * as store from './store'

/**
 * Kleinanzeigen (Id 32): there is no API, so the app opens Kleinanzeigen's own form "Anzeige
 * aufgeben" in a window with my login and types the offer into it. It never presses "Anzeige
 * aufgeben": I check the form and publish it myself. Selectors and timings come from the spike
 * (docs/spikes/kleinanzeigen-form.md); whatever the app could not set is named in a message, so
 * a changed page costs some typing, not a wrong ad.
 */

let open: BrowserWindow | null = null

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** The pictures as they would go to eBay, as files the form's upload field can take. */
async function pictureFiles(offer: Offer, pictures: Map<string, Picture>): Promise<string[]> {
  const dir = join(app.getPath('temp'), 'ssf-kleinanzeigen', offer.id)
  await fs.rm(dir, { recursive: true, force: true })
  await fs.mkdir(dir, { recursive: true })
  const files: string[] = []
  for (const [index, spec] of ebayPictures(offer).slice(0, KA_PICTURES_MAX).entries()) {
    const picture = pictures.get(spec.pictureId)
    if (!picture) throw new Error('Ein Bild ist nicht mehr im Ordner.')
    const file = join(dir, `${String(index + 1).padStart(2, '0')}.jpg`)
    await fs.writeFile(file, await renderEbayPicture(picture, spec))
    files.push(file)
  }
  return files
}

/**
 * Types the ad into the loaded form; returns what could not be set (German, for me). Runs with
 * the browser's own protocol attached: it fills the file field, and it lets the page act as
 * focused, so the form reacts (category suggestion on leaving the title) even while I look at
 * another window.
 */
export async function fillForm(
  win: BrowserWindow,
  ad: KleinanzeigenAd,
  files: string[]
): Promise<string[]> {
  const protocol = win.webContents.debugger
  protocol.attach('1.3')
  try {
    await protocol.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
    return await typeAd(win, ad, files)
  } finally {
    if (protocol.isAttached()) protocol.detach()
  }
}

async function typeAd(win: BrowserWindow, ad: KleinanzeigenAd, files: string[]): Promise<string[]> {
  const page = win.webContents
  const js = <T>(code: string): Promise<T> => page.executeJavaScript(code) as Promise<T>
  const appears = async (selector: string, ms: number): Promise<boolean> => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(250)) {
      if (await js<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`)) return true
    }
    return false
  }
  // The form is a React page: a value set by script is ignored, typed text is taken.
  const type = async (selector: string, text: string): Promise<boolean> => {
    const focused = await js<boolean>(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false
        el.scrollIntoView({ block: 'center' }); el.focus(); el.select(); return document.activeElement === el })()`
    )
    if (!focused) return false
    await page.insertText(text)
    await wait(300)
    return js<boolean>(
      `document.querySelector(${JSON.stringify(selector)}).value.replace(/\\r/g, '') === ${JSON.stringify(text)}`
    )
  }
  const click = (selector: string): Promise<boolean> =>
    js<boolean>(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.click(); return !!el })()`
    )
  const clickButton = (text: string): Promise<boolean> =>
    js<boolean>(
      `(() => { const el = [...document.querySelectorAll('button,[role=option]')].find((b) => b.innerText.trim().startsWith(${JSON.stringify(text)})); if (el) el.click(); return !!el })()`
    )

  const missing: string[] = []
  const step = async (name: string, run: () => Promise<boolean>): Promise<void> => {
    try {
      if (!(await run())) missing.push(name)
    } catch (error) {
      console.error(`kleinanzeigen: ${name}`, error)
      missing.push(name)
    }
  }

  if (!(await appears('#ad-title', 15000))) return ['das ganze Formular (Seite nicht erkannt)']

  // Pictures first, they upload while the rest is typed. A page cannot fill a file field; the
  // browser's own protocol can.
  await step('Bilder', async () => {
    const { root } = await page.debugger.sendCommand('DOM.getDocument')
    const { nodeId } = await page.debugger.sendCommand('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: 'input[type=file]'
    })
    if (!nodeId) return false
    await page.debugger.sendCommand('DOM.setFileInputFiles', { nodeId, files })
    return true
  })
  await step('Titel', () => type('#ad-title', ad.title))
  // leaving the title makes Kleinanzeigen suggest a category
  await js(`document.activeElement && document.activeElement.blur()`)
  await step('Beschreibung', () => type('#ad-description', ad.description))
  if (ad.priceEur !== null) {
    await step('Preis', () => type('#ad-price-amount', String(ad.priceEur)))
    await js(`document.activeElement && document.activeElement.blur()`)
    await step('Preistyp VB', async () => {
      if (!(await click('#ad-price-type')) || !(await appears('[role=option]', 3000))) return false
      await clickButton('VB')
      await wait(400)
      return js<boolean>(`document.querySelector('input[name=priceType]')?.value === 'NEGOTIABLE'`)
    })
  } else {
    missing.push('Preis (kein Preisvorschlag im Angebot)')
  }
  // The category's own fields (shipping, condition) exist only once a category is chosen.
  await step('Kategorie', async () => {
    if (!(await appears('input[name="category-suggestions"]', 8000))) return false
    await click('input[name="category-suggestions"]')
    return true
  })
  await step('„Nur Abholung“', async () => {
    if (!(await appears('#ad-shipping-enabled-no', 6000))) return false
    await click('#ad-shipping-enabled-no')
    await wait(400)
    return js<boolean>(`document.querySelector('#ad-shipping-enabled-no').checked`)
  })
  if (ad.condition !== null) {
    // not every category asks for a condition; where there is no such button nothing is missing
    const asked = await clickButton('Zustand auswählen')
    if (asked) {
      await step('Zustand', async () => {
        const radio = `input[type=radio][value="${ad.condition}"]`
        if (!(await appears(radio, 4000))) return false
        await click(radio)
        await wait(300)
        return clickButton('Bestätigen')
      })
    }
  }
  await js(`window.scrollTo({ top: 0 })`)
  return missing
}

/** Remembers the ad once I published it: Kleinanzeigen then shows its confirmation page. */
async function rememberPublished(offerId: string, adId: string): Promise<void> {
  const offer = await store.saveOffer({
    ...(await store.getOffer(offerId)),
    kleinanzeigen: { adId, publishedAt: new Date().toISOString() }
  })
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.offerUpdated, offer)
}

/**
 * Opens Kleinanzeigen's form for an offer and fills it. Resolves when the window is open; the
 * filling goes on in it, also after a login that Kleinanzeigen asks for first.
 */
export async function openKleinanzeigen(
  offerId: string,
  pictures: Map<string, Picture>
): Promise<void> {
  const offer = await store.getOffer(offerId)
  const problems = kleinanzeigenProblems(offer)
  if (problems.length > 0) throw new Error(problems.join(' '))
  const ad = kleinanzeigenAd(offer)
  const files = await pictureFiles(offer, pictures)

  open?.destroy()
  const win = new BrowserWindow({
    width: 1100,
    height: 950,
    title: 'Kleinanzeigen',
    autoHideMenuBar: true,
    // its own lasting session: I log in once, not for every ad
    webPreferences: { partition: 'persist:kleinanzeigen', sandbox: true }
  })
  open = win
  win.on('closed', () => {
    if (open === win) open = null
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  let filled = false
  win.webContents.on('did-finish-load', () => {
    const url = win.webContents.getURL()
    const adId = publishedAdId(url)
    if (adId) {
      void rememberPublished(offerId, adId).catch((error) =>
        console.error('kleinanzeigen: remember', error)
      )
      return
    }
    // the form itself: at once when logged in, else after the login Kleinanzeigen sends me to
    if (filled || !url.startsWith(KA_POST_URL)) return
    filled = true
    void fillForm(win, ad, files)
      .catch((error) => {
        console.error('kleinanzeigen: fill', error)
        return ['das Formular (Fehler beim Ausfüllen)']
      })
      .then((missing) => {
        if (missing.length === 0 || win.isDestroyed()) return
        void dialog.showMessageBox(win, {
          type: 'warning',
          message: 'Nicht alles konnte eingetragen werden',
          detail: `Bitte von Hand ergänzen: ${missing.join(', ')}.`
        })
      })
  })
  void win.loadURL(KA_POST_URL).catch((error) => console.error('kleinanzeigen: load', error))
}
