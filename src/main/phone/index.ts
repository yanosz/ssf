import { app } from 'electron'
import { randomBytes } from 'crypto'
import { promises as fs } from 'fs'
import type { Server } from 'http'
import { hostname, networkInterfaces } from 'os'
import { join } from 'path'
import {
  PHONE_UPLOAD_FOLDER,
  PHONE_UPLOAD_PORT,
  lanAddress,
  serverErrorText,
  uploadHost,
  uploadUrl
} from '@shared/phoneUpload'
import type { Lang } from '@shared/lang'
import { MESSAGES } from '@shared/messages'
import type { PhoneUploadInfo } from '@shared/types'
import { loadConfig, saveConfig } from '../config'
import { startUploadServer } from './server'

let server: Server | undefined
let token: string | undefined
/** Why the server did not start: the listen error's code (undefined when it has none); null while it runs. */
let startError: { code: string | undefined } | null = null

/** App-owned folder the phone pictures land in; scanned next to the picture folder. */
export function phoneUploadFolder(): string {
  return join(app.getPath('userData'), PHONE_UPLOAD_FOLDER)
}

/**
 * Starts the upload server for the phone (Id 29). Never throws: a busy port is reported in
 * "Handy verbinden" instead, the rest of the app works without it.
 */
export async function startPhoneUpload(onUpload: (path: string) => void): Promise<void> {
  const config = await loadConfig()
  token = config.phoneUploadToken ?? randomBytes(16).toString('base64url')
  if (!config.phoneUploadToken) await saveConfig({ ...config, phoneUploadToken: token })
  try {
    await fs.mkdir(phoneUploadFolder(), { recursive: true })
    server = await startUploadServer({
      folder: phoneUploadFolder(),
      token,
      port: PHONE_UPLOAD_PORT,
      onUpload
    })
    startError = null
  } catch (error) {
    console.error('phone upload server did not start', error)
    startError = { code: (error as NodeJS.ErrnoException).code }
  }
}

/** URL and what keeps the phone from connecting, in the language of the offer's place (Id 40). */
export function phoneUploadInfo(lang: Lang = 'de'): PhoneUploadInfo {
  const addresses = Object.values(networkInterfaces()).flatMap((list) => list ?? [])
  const host = uploadHost(hostname(), addresses)
  const offline = lanAddress(addresses) === null
  return {
    url: host && token ? uploadUrl(host, PHONE_UPLOAD_PORT, token) : null,
    error: startError
      ? serverErrorText(startError.code, lang)
      : offline
        ? MESSAGES[lang].phoneOffline
        : null
  }
}

export function stopPhoneUpload(): void {
  server?.close()
  server = undefined
}
