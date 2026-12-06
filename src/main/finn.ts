import { BrowserWindow, dialog, session, type WebContents } from 'electron'
import { IPC } from '@shared/api'
import {
  FINN_NO_SHIPPING_LABEL,
  FINN_PACKAGE_SIZES,
  FINN_START_URL,
  finnAd,
  finnDraftUrl,
  finnPage,
  finnProblems,
  type FinnAd,
  type FinnPage
} from '@shared/finn'
import type { Picture } from '@shared/types'
import { broadcast } from './broadcast'
import {
  appears,
  bannerAnswered,
  formWindow,
  pictureFiles,
  setFiles,
  typeText,
  wait,
  withProtocol
} from './formWindow'
import * as store from './store'

/**
 * finn.no (Id 40): there is no API for private sellers, so the app opens FINN's own form "Ny
 * annonse" in a window with my login and fills it. The form has three pages and I go on from
 * each ("Gå videre"); the app fills a page when it comes up. It never clicks "Gå videre" and
 * never "Gå til betaling": I check the ad and publish it myself. Everything this window says is
 * Norwegian. Selectors and timings: docs/spikes/finn-form.md.
 */

let open: BrowserWindow | null = null

/** Its own lasting session: I log in (code by e-mail and BankID) and answer the banner once. */
const PARTITION = 'persist:finn'

/** Sourcepoint's cookie layer over the whole page; its buttons are in an iframe, mine to click. */
const BANNER_OPEN = `document.documentElement.classList.contains('sp-message-open')`

/** A window on finn.no in that session; the one before it is closed. */
function finnWindow(title: string): BrowserWindow {
  open?.destroy()
  const win = formWindow(title, PARTITION)
  open = win
  win.on('closed', () => {
    if (open === win) open = null
  })
  return win
}

/** Whether the stored session is logged in: only then FINN serves "Lag ny annonse". */
export async function finnLoggedIn(): Promise<boolean> {
  try {
    const response = await session.fromPartition(PARTITION).fetch(FINN_START_URL)
    return response.ok && response.url.startsWith(FINN_START_URL)
  } catch (error) {
    console.error('finn: status', error)
    return false
  }
}

/**
 * A window to log in and to answer the cookie banner, once. FINN sends a logged-out window to
 * Vend's login (a code by e-mail, then BankID, over several hosts); being back on "Lag ny
 * annonse" is the proof of the login. The window closes by itself when that and the banner are
 * done. Resolves with whether I got as far as being logged in.
 */
export async function finnLogin(): Promise<boolean> {
  const win = finnWindow('Logg inn på finn.no')
  let loggedIn = false
  const done = new Promise<void>((resolve) => {
    win.on('closed', () => resolve())
    win.webContents.on('did-finish-load', () => {
      if (finnPage(win.webContents.getURL())?.page !== 'start') return
      const stillHere = (): boolean =>
        !win.isDestroyed() && finnPage(win.webContents.getURL())?.page === 'start'
      loggedIn = true
      void bannerAnswered(win.webContents, BANNER_OPEN, stillHere).then((answered) => {
        if (answered && !win.isDestroyed()) win.close()
      })
    })
  })
  void win.loadURL(FINN_START_URL).catch((error) => console.error('finn: load', error))
  await done
  return loggedIn
}

/** Forgets the finn.no session: login, cookies, the banner's answer. */
export async function finnLogout(): Promise<void> {
  open?.destroy()
  await session.fromPartition(PARTITION).clearStorageData()
}

/**
 * Opens FINN's form for an offer and fills it: the offer's draft on FINN if it has a FINN-kode,
 * else a new draft whose FINN-kode the offer keeps from the first moment (one draft per offer).
 * Without a login, the login window comes first. Resolves when the window with the form is open;
 * the filling goes on in it.
 */
export async function openFinn(offerId: string, pictures: Map<string, Picture>): Promise<void> {
  const offer = await store.getOffer(offerId)
  const problems = finnProblems(offer)
  if (problems.length > 0) throw new Error(problems.join(' '))
  const ad = finnAd(offer)
  const files = await pictureFiles(offer, pictures, 'ssf-finn')
  if (!(await finnLoggedIn()) && !(await finnLogin())) {
    throw new Error('Ikke logget inn på finn.no: innloggingsvinduet ble lukket.')
  }
  const win = finnWindow('finn.no')
  const page = win.webContents
  let finnkode = offer.finn?.finnkode ?? null
  /** The Torget card was clicked: the next draft page is the new draft of this offer. */
  let draftAsked = false
  // Each page is filled once per opening of the window, so a reload does not type over what I
  // corrected. A load that comes before the filling was through starts it over.
  const filled = new Set<FinnPage['page']>()
  let load = 0

  // What comes after "Gå til betaling" has not been seen (Id 40, open): the log shows it.
  const navigated = (url: string): void => {
    console.log('finn:', loggable(url))
    const at = finnPage(url)
    if (finnkode === null && draftAsked && at?.page === 'torget' && at.finnkode) {
      finnkode = at.finnkode
      void rememberDraft(offerId, at.finnkode).catch((error) =>
        console.error('finn: remember', error)
      )
    }
  }
  page.on('did-navigate', (_event, url) => navigated(url))
  page.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) navigated(url)
  })

  page.on('did-finish-load', () => {
    const url = page.getURL()
    const at = finnPage(url)
    if (!at) return
    const mine = ++load
    const stillHere = (): boolean => {
      if (win.isDestroyed() || mine !== load) return false
      const now = finnPage(page.getURL())
      return now?.page === at.page && now.finnkode === at.finnkode
    }
    if (at.page === 'start') {
      if (finnkode !== null || draftAsked) return
      void makeDraft(page, stillHere)
        .then((made) => {
          if (made === null) return
          draftAsked = true
          if (!made && !win.isDestroyed()) {
            void dialog.showMessageBox(win, {
              type: 'warning',
              message: 'Fant ikke «Torget» på siden',
              detail: 'Trykk på «Torget» selv; appen fyller ut annonsen når skjemaet kommer.'
            })
          }
        })
        .catch((error) => console.error('finn: draft', error))
      return
    }
    if (at.finnkode !== finnkode || filled.has(at.page)) return
    void fillPage(page, at.page, ad, files, stillHere)
      .catch((error) => {
        console.error(`finn: fill ${at.page}`, error)
        return stillHere() ? { missing: ['siden (feil under utfyllingen)'], notes: [] } : null
      })
      .then((report) => {
        if (report === null) return
        filled.add(at.page)
        tell(win, report)
      })
  })
  void win
    .loadURL(finnkode === null ? FINN_START_URL : finnDraftUrl(finnkode))
    .catch((error) => console.error('finn: load', error))
}

/** An address as the log shows it: origin and path, of the query only the ad's number. */
function loggable(url: string): string {
  try {
    const parsed = new URL(url)
    const adId = parsed.searchParams.get('adId')
    return parsed.origin + parsed.pathname + (adId ? `?adId=${adId}` : '')
  } catch {
    return '(no address)'
  }
}

/** The offer keeps the FINN-kode of its draft from the first moment, so it never gets a second. */
async function rememberDraft(offerId: string, finnkode: string): Promise<void> {
  const offer = await store.saveOffer({
    ...(await store.getOffer(offerId)),
    finn: { finnkode, openedAt: new Date().toISOString(), publishedAt: null }
  })
  broadcast(IPC.offerUpdated, offer)
}

/** What the app could not set on a page (mine to fill), and what I should know about it. */
interface Report {
  missing: string[]
  notes: string[]
}

function tell(win: BrowserWindow, { missing, notes }: Report): void {
  if ((missing.length === 0 && notes.length === 0) || win.isDestroyed()) return
  const detail = [missing.length > 0 ? `Fyll inn selv: ${missing.join(', ')}.` : '', ...notes]
  void dialog.showMessageBox(win, {
    type: missing.length > 0 ? 'warning' : 'info',
    message: missing.length > 0 ? 'Ikke alt kunne fylles ut' : 'Merk',
    detail: detail.filter(Boolean).join('\n\n')
  })
}

/*
 * Page-side JavaScript. FINN's fields are web components with an open shadow root; the real
 * input, textarea or select is inside. They are found by their label, never by id (React ids).
 */

/** The component of a field of the form, by its label. */
const FIELD = `((label) => [...document.querySelectorAll('form w-textfield, form w-textarea, form w-select, form w-combobox')].find((el) => (el.getAttribute('label') ?? el.getAttribute('aria-label')) === label))`
const field = (label: string): string => `${FIELD}(${JSON.stringify(label)})`
/** The real control in a field's shadow root. */
const control = (label: string, tag: 'input' | 'textarea' | 'select'): string =>
  `${field(label)}?.shadowRoot?.querySelector('${tag}')`
/** Empty as FINN's selects say it: "" for a field, "0" for a category level. */
const EMPTY = `['', '0']`
const CATEGORY_LEVELS = ['Hovedkategori', 'Underkategori', 'Produktkategori']
/** Pictures in the draft; one that is still uploading has a blob address, not FINN's. */
const PICTURES = `[...document.querySelectorAll('[data-testid=image-grid] li')].filter((li) => li.querySelector('img')).length`
const UPLOADED = `[...document.querySelectorAll('[data-testid=image-grid] li')].filter((li) => [...li.querySelectorAll('img')].some((img) => img.src.includes('finncdn'))).length`
const ASSISTANT = `document.querySelector('#oneshot-suggest-draft-button')`
const MODAL = `document.querySelector('w-modal.oneshot-modal')`
/**
 * The assistant's modal is closed, its dialog included: that one stays open for about 0.3 s
 * after the modal says it is hidden, and until then no field of the form takes the focus.
 */
const MODAL_GONE = `(() => { const m = ${MODAL}; return !m || (!m.show && !m.shadowRoot?.querySelector('dialog')?.open) })()`

/** The Torget card of "Lag ny annonse", inside the shadow root of the start page's podlet. */
const TORGET_CARD = `document.querySelector('ad-insertion-frontpage-private-podlet-isolated')?.shadowRoot?.querySelector('[data-recommerce-card]')`

/**
 * The start page, for an offer without a draft: one click on the Torget card makes the draft;
 * FINN then loads its page 1, whose address carries the new FINN-kode. True when clicked, false
 * when there was no card, null when the page was left first.
 */
async function makeDraft(page: WebContents, stillHere: () => boolean): Promise<boolean | null> {
  if (!(await bannerAnswered(page, BANNER_OPEN, stillHere))) return null
  if (!(await appears(page, `!!${TORGET_CARD}`, 15000, stillHere)))
    return stillHere() ? false : null
  return (await page.executeJavaScript(
    `(() => { const card = ${TORGET_CARD}; if (!card) return false; card.click(); return true })()`
  )) as boolean
}

/**
 * Fills one page of the form once the cookie banner is out of the way; null when the page was
 * left before the filling was through (then the next load starts over).
 */
async function fillPage(
  page: WebContents,
  which: Exclude<FinnPage['page'], 'start'>,
  ad: FinnAd,
  files: string[],
  stillHere: () => boolean
): Promise<Report | null> {
  if (!(await bannerAnswered(page, BANNER_OPEN, stillHere))) return null
  const fill = (): Promise<Report> =>
    which === 'torget'
      ? fillTorget(page, ad, files, stillHere)
      : which === 'delivery'
        ? fillDelivery(page, ad, stillHere)
        : fillProducts(page, stillHere)
  // A filling of a page I already left may still hold the protocol for a moment; it lets go as
  // soon as it notices.
  const report = page.debugger.isAttached() ? await fill() : await withProtocol(page, fill)
  return stillHere() ? report : null
}

/** Runs one part of a page's filling; what fails is named in `missing`. */
function stepper(
  missing: string[],
  stillHere: () => boolean
): (name: string, run: () => Promise<boolean>) => Promise<void> {
  return async (name, run) => {
    if (!stillHere()) return
    try {
      if (!(await run())) missing.push(name)
    } catch (error) {
      console.error(`finn: ${name}`, error)
      missing.push(name)
    }
  }
}

/**
 * Page 1, "Torget": pictures, then category and the category's own fields from FINN's assistant,
 * then title, text, price and Tilstand typed by the app (after the assistant, so the app's text
 * wins). A draft that has pictures already keeps them; one with a category keeps it.
 */
async function fillTorget(
  page: WebContents,
  ad: FinnAd,
  files: string[],
  stillHere: () => boolean
): Promise<Report> {
  const js = <T>(code: string): Promise<T> => page.executeJavaScript(code) as Promise<T>
  const missing: string[] = []
  const notes: string[] = []
  const step = stepper(missing, stillHere)

  if (!(await appears(page, `!!${control('Annonseoverskrift', 'input')}`, 20000, stillHere))) {
    return { missing: ['hele skjemaet (siden ble ikke gjenkjent)'], notes }
  }

  const before = await js<number>(PICTURES)
  if (before > 0) {
    notes.push(
      `Annonsen hadde allerede ${before} bilder. Appen har latt dem være og ikke lagt til flere.`
    )
  } else {
    await step('Bilder', async () => {
      if (!(await setFiles(page, 'form input[type=file]', files))) return false
      // seen: seven pictures within two seconds; the assistant needs them up
      return appears(page, `${UPLOADED} >= ${files.length}`, 30000 + files.length * 3000, stillHere)
    })
  }

  const hasCategory = await js<boolean>(
    `!${EMPTY}.includes(String(${field('Hovedkategori')}?.value ?? ''))`
  )
  if (!hasCategory) await step('Kategori', () => suggestCategory(page, stillHere))

  const type = async (label: string, tag: 'input' | 'textarea', text: string): Promise<boolean> => {
    const typed = await typeText(page, control(label, tag), text)
    await js(`${control(label, tag)}?.blur()`)
    return typed
  }
  await step('Annonseoverskrift', () => type('Annonseoverskrift', 'input', ad.title))
  await step('Beskrivelse', () => type('Beskrivelse', 'textarea', ad.description))
  if (ad.priceNok !== null) {
    await step('Pris', () => type('Pris', 'input', String(ad.priceNok)))
  } else if (await js<boolean>(`!${control('Pris', 'input')}?.value`)) {
    missing.push('Pris')
  }
  if (ad.condition !== null) {
    const condition = ad.condition
    // the select is there once a subcategory is chosen
    await step('Tilstand', async () => {
      if (!(await appears(page, `!!${control('Tilstand', 'select')}`, 5000, stillHere)))
        return false
      return chooseOption(page, 'Tilstand', condition)
    })
  }

  // What is still empty: the category, and the category's own fields FINN's assistant left
  // (seen: Merke, Passform).
  const empty = await js<string[]>(
    `[...document.querySelectorAll('form w-select, form w-combobox')]
      .filter((el) => ${EMPTY}.includes(String(el.value ?? '')))
      .map((el) => el.getAttribute('label') ?? el.getAttribute('aria-label'))
      .filter(Boolean)`
  )
  for (const label of empty) {
    const name = CATEGORY_LEVELS.includes(label) ? 'Kategori' : label
    if (!missing.includes(name)) missing.push(name)
  }
  if (!(await js<boolean>(`!!${field('Hovedkategori')}`)) && !missing.includes('Kategori')) {
    missing.push('Kategori')
  }
  await js(`window.scrollTo({ top: 0 })`)
  return { missing, notes }
}

/** Sets a select of the form: the inner select's value, then the events React listens to. */
async function chooseOption(page: WebContents, label: string, value: string): Promise<boolean> {
  const set = (await page.executeJavaScript(
    `(() => { const s = ${control(label, 'select')}
      if (!s || ![...s.options].some((o) => o.value === ${JSON.stringify(value)})) return false
      s.value = ${JSON.stringify(value)}
      s.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      s.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
      return true })()`
  )) as boolean
  if (!set) return false
  await wait(500)
  return (await page.executeJavaScript(
    `String(${field(label)}?.value) === ${JSON.stringify(value)}`
  )) as boolean
}

/** How long FINN's assistant may take for its suggestions (seen: 7 to 10 s). */
const ASSISTANT_MS = 45000

/**
 * FINN's assistant "Foreslå et utkast" is the only place the form proposes a category. Of its
 * suggestions the app keeps the category and the category's own fields, not its title, text and
 * price. It needs three pictures. True when the category is set; on anything else the modal is
 * closed again and the category is mine.
 */
async function suggestCategory(page: WebContents, stillHere: () => boolean): Promise<boolean> {
  const js = <T>(code: string): Promise<T> => page.executeJavaScript(code) as Promise<T>
  if ((await js<number>(UPLOADED)) < 3) return false
  if (
    !(await js<boolean>(
      `(() => { const b = ${ASSISTANT}; if (!b) return false; b.click(); return true })()`
    ))
  ) {
    return false
  }
  try {
    const ready = `(() => { const m = ${MODAL}; return !!m && m.querySelectorAll('w-checkbox').length > 0 &&
      [...m.querySelectorAll('w-button')].some((b) => b.textContent.trim() === 'Legg til i annonsen') })()`
    if (!(await appears(page, ready, ASSISTANT_MS, stillHere))) return false
    for (const what of ['Overskrift', 'Beskrivelse', 'Pris']) {
      const box = `[...${MODAL}.querySelectorAll('w-checkbox')].find((c) => (c.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(what + ':')}))`
      await js(
        `(() => { const box = ${box}; if (box?.checked) box.shadowRoot.querySelector('input').click() })()`
      )
      await wait(300)
      if (await js<boolean>(`!!${box}?.checked`)) return false
    }
    await js(
      `[...${MODAL}.querySelectorAll('w-button')].find((b) => b.textContent.trim() === 'Legg til i annonsen').click()`
    )
    if (!(await appears(page, MODAL_GONE, 15000, stillHere))) return false
    // the category's levels and fields load one after another (seen: at once)
    return await appears(
      page,
      `!${EMPTY}.includes(String(${field('Hovedkategori')}?.value ?? '')) && !!${control('Tilstand', 'select')}`,
      10000,
      stillHere
    )
  } finally {
    if (stillHere() && !(await js<boolean>(MODAL_GONE))) {
      await js(
        `(() => { const m = ${MODAL}; const close = m.querySelector('w-modal-header')?.shadowRoot?.querySelector('w-button[part=close]')
          if (close) close.click(); else m.close() })()`
      )
      await appears(page, MODAL_GONE, 5000, stillHere)
    }
  }
}

/** A radio of "Velg pakkestørrelse", by the text of the h3 its aria-labelledby points to. */
const packageRadio = (label: string): string =>
  `(() => { const h = [...document.querySelectorAll('#tjt-delivery-form h3')].find((h) => h.textContent.trim() === ${JSON.stringify(label)})
    return h ? document.querySelector('#tjt-delivery-form w-radio[aria-labelledby="' + h.id + '"]') : null })()`

/** A text field of the delivery form, by its label. */
const deliveryField = (label: string): string =>
  `[...document.querySelectorAll('#tjt-delivery-form w-textfield, #tjt-delivery-form w-combobox')].find((el) => el.getAttribute('label') === ${JSON.stringify(label)})`

/**
 * Page 2, "Sending og overlevering": the ad's package size for Fiks ferdig, or "Jeg kan ikke
 * sende varen". How to sell, name, phone, address and "Husk meg" are mine.
 */
async function fillDelivery(
  page: WebContents,
  ad: FinnAd,
  stillHere: () => boolean
): Promise<Report> {
  const label =
    ad.handover === 'pickup'
      ? FINN_NO_SHIPPING_LABEL
      : FINN_PACKAGE_SIZES.find((p) => p.id === ad.packageSize)?.label
  if (!label) return { missing: ['Pakkestørrelse'], notes: [] }
  const missing: string[] = []
  await stepper(missing, stillHere)(`«${label}»`, async () => {
    if (!(await appears(page, `!!${packageRadio(label)}`, 15000, stillHere))) return false
    await page.executeJavaScript(
      `(() => { const r = ${packageRadio(label)}; if (!r.checked) (r.shadowRoot?.querySelector('input') ?? r).click() })()`
    )
    await wait(500)
    return (await page.executeJavaScript(`${packageRadio(label)}?.checked === true`)) as boolean
  })
  // With Fiks ferdig FINN asks who sends it and from where; mine to type, once (FINN can
  // remember them). Named while they are empty.
  if (ad.handover === 'fiksFerdig' && missing.length === 0 && stillHere()) {
    const contact = ['Fullt navn', 'Telefonnummer', 'Gatenavn', 'Husnummer']
    await appears(page, `!!${deliveryField(contact[0])}`, 3000, stillHere)
    for (const label of contact) {
      if (await page.executeJavaScript(`${deliveryField(label)}?.value === ''`)) missing.push(label)
    }
  }
  return { missing, notes: [] }
}

/** The package of "Velg produkter" by its name; the card's label holds the radio. */
const BASIS = `(() => { const h = [...document.querySelectorAll('label h3')].find((h) => h.textContent.trim() === 'Basis')
  return h ? h.closest('label').querySelector('w-radio') : null })()`

/**
 * Page 3, "Velg produkter": "Basis", the free ad. Nothing else: the button under it ("Gå til
 * betaling") orders the ad, and that is mine.
 */
async function fillProducts(page: WebContents, stillHere: () => boolean): Promise<Report> {
  const missing: string[] = []
  await stepper(missing, stillHere)('«Basis»', async () => {
    if (!(await appears(page, `!!${BASIS}`, 15000, stillHere))) return false
    await page.executeJavaScript(`(() => { const r = ${BASIS}; if (!r.checked) r.click() })()`)
    await wait(500)
    return (await page.executeJavaScript(`${BASIS}?.checked === true`)) as boolean
  })
  return { missing, notes: [] }
}
