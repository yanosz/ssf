import { app } from 'electron'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { Offer } from '@shared/types'
import { writeFileAtomic } from './atomicWrite'

/** Offers live as one JSON file each in <userData>/offers. */
function offersDir(): string {
  return join(app.getPath('userData'), 'offers')
}

function offerFile(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`invalid offer id ${id}`)
  return join(offersDir(), `${id}.json`)
}

/** Defaults for every field; files written by older versions get missing fields from here. */
function emptyOffer(): Offer {
  const now = new Date().toISOString()
  return {
    id: randomUUID(),
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    pictureIds: [],
    ebaySet: null,
    identification: '',
    title: '',
    bullets: [],
    description: '',
    categoryPath: '',
    aspects: [],
    dimensionsCm: null,
    weightKg: null,
    drafts: [],
    lastStep: 'pictures',
    ebayCategory: null,
    ebayCategoryPickedByMe: false,
    conditionId: null,
    comps: [],
    compsQuery: '',
    priceProposal: null,
    startPriceEur: null,
    buyNowPriceEur: null,
    format: 'auction',
    shipByDate: null,
    durationDays: 7,
    shippingCheapTierId: null,
    shippingInsuredTierId: null,
    shippingHermesTierId: null,
    ebay: { itemId: null, url: null, scheduledFor: null, liveSince: null, pictureUrls: [] },
    aiCostUsd: 0,
    conditionText: ''
  }
}

async function readOffer(file: string): Promise<Offer> {
  return { ...emptyOffer(), ...(JSON.parse(await fs.readFile(file, 'utf8')) as Partial<Offer>) }
}

export async function listOffers(): Promise<Offer[]> {
  const dir = offersDir()
  await fs.mkdir(dir, { recursive: true })
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'))
  const offers = await Promise.all(files.map((f) => readOffer(join(dir, f))))
  return offers.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getOffer(id: string): Promise<Offer> {
  return readOffer(offerFile(id))
}

export async function createOffer(
  durationDays: Offer['durationDays'] = 7,
  shipByDate: string | null = null,
  format: Offer['format'] = 'auction'
): Promise<Offer> {
  return saveOffer({ ...emptyOffer(), durationDays, shipByDate, format })
}

export async function saveOffer(offer: Offer): Promise<Offer> {
  const saved = { ...offer, updatedAt: new Date().toISOString() }
  await writeFileAtomic(offerFile(saved.id), JSON.stringify(saved, null, 2))
  return saved
}

export async function deleteOffer(id: string): Promise<void> {
  await fs.rm(offerFile(id), { force: true })
}
