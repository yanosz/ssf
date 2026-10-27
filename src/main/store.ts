import { app } from 'electron'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { Offer } from '@shared/types'

/** Offers live as one JSON file each in <userData>/offers. */
function offersDir(): string {
  return join(app.getPath('userData'), 'offers')
}

function offerFile(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`invalid offer id ${id}`)
  return join(offersDir(), `${id}.json`)
}

export async function listOffers(): Promise<Offer[]> {
  const dir = offersDir()
  await fs.mkdir(dir, { recursive: true })
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'))
  const offers = await Promise.all(
    files.map(async (f) => JSON.parse(await fs.readFile(join(dir, f), 'utf8')) as Offer)
  )
  return offers.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function createOffer(): Promise<Offer> {
  const now = new Date().toISOString()
  const offer: Offer = {
    id: randomUUID(),
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    pictureIds: [],
    title: '',
    description: '',
    conditionText: ''
  }
  return saveOffer(offer)
}

export async function saveOffer(offer: Offer): Promise<Offer> {
  const saved = { ...offer, updatedAt: new Date().toISOString() }
  await fs.mkdir(offersDir(), { recursive: true })
  await fs.writeFile(offerFile(saved.id), JSON.stringify(saved, null, 2))
  return saved
}

export async function deleteOffer(id: string): Promise<void> {
  await fs.rm(offerFile(id), { force: true })
}
