import { app, dialog, ipcMain, shell } from 'electron'
import { IPC } from '@shared/api'
import type {
  AppConfig,
  DurationDays,
  FinnHandover,
  ListingFormat,
  ListingText,
  Offer,
  Picture,
  Platform
} from '@shared/types'
import { resolveAiModel } from '@shared/ai/models'
import type { Lang } from '@shared/lang'
import { isPlatform } from '@shared/platform'
import type { EbayPicture } from '@shared/pictureVariant'
import { shipByPassed } from '@shared/shipping/handling'
import { broadcast } from './broadcast'
import { loadConfig, updateConfig } from './config'
import {
  runAspectsFill,
  runDetailsProposal,
  runDraftRound,
  runPictureProposal,
  runPriceProposal,
  runTextReview
} from './ai/tasks'
import { authStatus, finishBrowserLogin, login, loginInBrowser, logout } from './ebay/auth'
import { readHandlingTimes, setHandlingTime } from './ebay/handlingTime'
import {
  createScheduledListing,
  discardListing,
  publishNow,
  refreshStatuses,
  reviseListing
} from './ebay/listing'
import { aspectsForCategory, conditionsForCategory, suggestCategories } from './ebay/taxonomy'
import { finnLoggedIn, finnLogin, finnLogout, openFinn } from './finn'
import {
  kleinanzeigenLoggedIn,
  kleinanzeigenLogin,
  kleinanzeigenLogout,
  openKleinanzeigen
} from './kleinanzeigen'
import { phoneUploadInfo, startPhoneUpload, stopPhoneUpload } from './phone'
import {
  applyPictureFolder,
  currentPictures,
  phonePictureArrived,
  pictureFolderStatus,
  stopWatchingFolder
} from './pictures/library'
import { getThumbnailDataUrl } from './pictures/thumbnails'
import { ebayPictureThumbnail } from './pictures/variants'
import { photosLibraryOriginals } from './platform/photosLibrary'
import {
  closeResearch,
  currentPageContext,
  focusMainWindow,
  goBack,
  goForward,
  navigate,
  openResearch,
  researchOfferId,
  setResearchBusy
} from './research'
import { saveSecrets, secretsStatus } from './secrets'
import * as store from './store'

async function setPictureFolder(folder: string): Promise<AppConfig> {
  const next = await updateConfig({ pictureFolder: folder })
  await applyPictureFolder(folder)
  return next
}

export async function registerIpc(): Promise<void> {
  await startPhoneUpload((path) => void phonePictureArrived(path))
  const config = await loadConfig()
  await applyPictureFolder(config.pictureFolder)

  ipcMain.handle(IPC.getConfig, (): Promise<AppConfig> => loadConfig())
  ipcMain.handle(IPC.phoneUploadInfo, (_event, lang?: Lang) =>
    phoneUploadInfo(lang === 'nb' ? 'nb' : 'de')
  )

  ipcMain.handle(IPC.choosePictureFolder, async (): Promise<AppConfig> => {
    const current = await loadConfig()
    const result = await dialog.showOpenDialog({
      title: 'Bilderordner wählen',
      defaultPath: current.pictureFolder ?? app.getPath('pictures'),
      // treatPackageAsDirectory: the Photos library is a package Finder does not open otherwise
      properties: ['openDirectory', 'createDirectory', 'treatPackageAsDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return current
    return setPictureFolder(result.filePaths[0])
  })

  ipcMain.handle(IPC.usePhotosLibrary, async (): Promise<AppConfig> => {
    const folder = await photosLibraryOriginals()
    return folder ? setPictureFolder(folder) : loadConfig()
  })

  ipcMain.handle(IPC.pictureFolderStatus, () => pictureFolderStatus())

  ipcMain.handle(IPC.listPictures, (): Picture[] => [...currentPictures().values()])

  ipcMain.handle(IPC.getThumbnail, async (_event, pictureId: string): Promise<string | null> => {
    const picture = currentPictures().get(pictureId)
    if (!picture) return null
    try {
      return await getThumbnailDataUrl(picture)
    } catch (error) {
      console.error('thumbnail failed', picture.path, error)
      return null
    }
  })

  ipcMain.handle(
    IPC.getEbayPictureThumbnail,
    async (_event, spec: EbayPicture): Promise<string | null> => {
      const pictures = currentPictures()
      const picture = pictures.get(spec.pictureId)
      if (!picture) return null
      try {
        return await ebayPictureThumbnail(spec, pictures)
      } catch (error) {
        console.error('eBay picture preview failed', picture.path, error)
        return null
      }
    }
  )

  ipcMain.handle(IPC.listOffers, (): Promise<Offer[]> => store.listOffers())
  ipcMain.handle(IPC.createOffer, async (_event, platform: Platform): Promise<Offer> => {
    if (!isPlatform(platform)) throw new Error(`unknown platform ${String(platform)}`)
    const config = await loadConfig()
    // Last used ship-by date is the default while it is still today or later (Id 26); today is
    // the local day, not the UTC one, which is still yesterday shortly after midnight.
    const last = config.lastShipByDate
    const shipBy = last && !shipByPassed(last, new Date()) ? last : null
    return store.createOffer(
      platform,
      config.lastDurationDays,
      shipBy,
      config.lastFormat,
      config.lastFinnHandover
    )
  })
  ipcMain.handle(IPC.saveOffer, (_event, offer: Offer): Promise<Offer> => store.saveOffer(offer))
  ipcMain.handle(IPC.deleteOffer, (_event, id: string): Promise<void> => store.deleteOffer(id))

  // the AI tasks (src/main/ai/tasks.ts)
  ipcMain.handle(IPC.proposePictures, (_event, id: string) => runPictureProposal(id))
  ipcMain.handle(IPC.draftOffer, (_event, id: string, feedback: string | null) =>
    runDraftRound(id, feedback ? { feedback } : null)
  )
  // "Weiter" into Kategorie & Merkmale or its start button (Id 35)
  ipcMain.handle(IPC.proposeDetails, (_event, id: string) => runDetailsProposal(id))
  ipcMain.handle(IPC.fillAspects, (_event, id: string) => runAspectsFill(id))
  ipcMain.handle(IPC.proposePrice, (_event, id: string) => runPriceProposal(id))
  ipcMain.handle(IPC.reviewText, (_event, id: string, text: ListingText) => runTextReview(id, text))

  ipcMain.handle(IPC.openResearch, async (_event, id: string): Promise<void> => {
    const offer = await store.getOffer(id)
    openResearch(id, offer.title || offer.identification || 'Produkt')
  })
  ipcMain.handle(IPC.researchNavigate, (_event, input: string) => navigate(input))
  ipcMain.handle(IPC.researchBack, () => goBack())
  ipcMain.handle(IPC.researchForward, () => goForward())
  // "Übernehmen" in the research toolbar: AI round with the page, result pushed to the app.
  ipcMain.handle(IPC.researchTake, async (): Promise<void> => {
    const id = researchOfferId()
    if (!id) return
    setResearchBusy(true)
    focusMainWindow()
    try {
      const page = await currentPageContext()
      const outcome = await runDraftRound(id, { page })
      // the app applies it to the offer as it stands then, like any other draft round (Id 37)
      broadcast(IPC.draftOutcome, { offerId: id, outcome })
      setResearchBusy(false, { message: 'Übernommen ✓ – Entwurf im Hauptfenster prüfen' })
    } catch (e) {
      setResearchBusy(false, { error: e instanceof Error ? e.message : String(e) })
    }
  })

  ipcMain.handle(IPC.searchCategories, (_event, query: string) => suggestCategories(query))
  ipcMain.handle(IPC.getConditions, (_event, categoryId: string) =>
    conditionsForCategory(categoryId)
  )
  ipcMain.handle(IPC.getCategoryAspects, (_event, categoryId: string) =>
    aspectsForCategory(categoryId)
  )

  ipcMain.handle(IPC.ebayStatus, () => authStatus())
  ipcMain.handle(IPC.ebayLogin, () => login())
  ipcMain.handle(IPC.ebayLoginInBrowser, () => loginInBrowser())
  ipcMain.handle(IPC.ebayFinishBrowserLogin, (_event, pasted: string) => finishBrowserLogin(pasted))
  ipcMain.handle(IPC.ebayLogout, async () => {
    await logout()
    return authStatus()
  })
  ipcMain.handle(IPC.createListing, (_event, id: string) =>
    createScheduledListing(id, currentPictures())
  )
  ipcMain.handle(IPC.publishNow, (_event, id: string) => publishNow(id, currentPictures()))
  ipcMain.handle(IPC.discardListing, (_event, id: string) => discardListing(id))
  ipcMain.handle(IPC.reviseListing, (_event, id: string) => reviseListing(id, currentPictures()))
  ipcMain.handle(IPC.refreshListingStatuses, () => refreshStatuses())
  ipcMain.handle(IPC.readHandlingTimes, () => readHandlingTimes())
  ipcMain.handle(IPC.setHandlingTime, (_event, id: string, days: number, shipByDate: string) =>
    setHandlingTime(id, days, shipByDate)
  )

  ipcMain.handle(IPC.openKleinanzeigen, (_event, id: string) =>
    openKleinanzeigen(id, currentPictures())
  )
  ipcMain.handle(IPC.kleinanzeigenStatus, () => kleinanzeigenLoggedIn())
  ipcMain.handle(IPC.kleinanzeigenLogin, () => kleinanzeigenLogin())
  ipcMain.handle(IPC.kleinanzeigenLogout, async () => {
    await kleinanzeigenLogout()
    return kleinanzeigenLoggedIn()
  })
  ipcMain.handle(IPC.openFinn, (_event, id: string) => openFinn(id, currentPictures()))
  ipcMain.handle(IPC.finnStatus, () => finnLoggedIn())
  ipcMain.handle(IPC.finnLogin, () => finnLogin())
  ipcMain.handle(IPC.finnLogout, async () => {
    await finnLogout()
    return finnLoggedIn()
  })
  ipcMain.handle(IPC.openExternal, (_event, url: string) => {
    if (/^https?:\/\//.test(url)) return shell.openExternal(url)
    return Promise.resolve()
  })

  ipcMain.handle(IPC.secretsStatus, () => secretsStatus())
  ipcMain.handle(IPC.saveSecrets, (_event, values: Parameters<typeof saveSecrets>[0]) =>
    saveSecrets(values)
  )

  // settings remembered from the UI
  ipcMain.handle(IPC.saveSeller, (_event, seller: AppConfig['seller']) => updateConfig({ seller }))
  ipcMain.handle(IPC.saveAiModel, (_event, model: unknown) =>
    updateConfig({ aiModel: resolveAiModel(model) })
  )
  ipcMain.handle(IPC.rememberShipByDate, (_event, iso: string) =>
    updateConfig({ lastShipByDate: iso })
  )
  ipcMain.handle(IPC.rememberDuration, (_event, days: DurationDays) =>
    updateConfig({ lastDurationDays: days })
  )
  ipcMain.handle(IPC.rememberFormat, (_event, format: ListingFormat) =>
    updateConfig({ lastFormat: format === 'fixedPrice' ? 'fixedPrice' : 'auction' })
  )
  ipcMain.handle(IPC.rememberFinnHandover, (_event, handover: FinnHandover) =>
    updateConfig({ lastFinnHandover: handover === 'fiksFerdig' ? 'fiksFerdig' : 'pickup' })
  )
}

export function shutdownIpc(): void {
  stopWatchingFolder()
  stopPhoneUpload()
  closeResearch()
}
