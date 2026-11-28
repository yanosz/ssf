import { randomBytes } from 'crypto'
import { existsSync, promises as fs } from 'fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http'
import { join } from 'path'
import {
  MAX_UPLOAD_BYTES,
  matchRoute,
  rejectUpload,
  sniffImageType,
  tooLargeMessage,
  uploadFileName
} from '@shared/phoneUpload'
import { uploadPage } from './page'

/**
 * Upload server for the phone (Id 29). Plain Node, no Electron imports, so it can be run on its
 * own. Two routes behind the token: GET /u/<token> serves the page, POST /u/<token> takes one
 * picture as the raw request body. Everything else is a plain 404.
 */
export interface UploadServerOptions {
  /** Where pictures are stored; must exist. */
  folder: string
  token: string
  port: number
  /** Called with the absolute path of every stored picture. */
  onUpload: (path: string) => void
}

/** Resolves once the server listens; rejects with the listen error (e.g. EADDRINUSE). */
export function startUploadServer(options: UploadServerOptions): Promise<Server> {
  const server = createServer((req, res) => {
    handle(req, res, options).catch((error) => {
      console.error('phone upload failed', error)
      if (!res.headersSent) reply(res, 500, 'Speichern auf dem Mac fehlgeschlagen.')
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    // all interfaces: the phone comes in over the Wi-Fi address
    server.listen(options.port, () => {
      server.off('error', reject)
      server.on('error', (error) => console.error('phone upload server', error))
      resolve(server)
    })
  })
}

let counter = 0

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  { folder, token, onUpload }: UploadServerOptions
): Promise<void> {
  const route = matchRoute(req.method, req.url, token)
  if (route === null) {
    reply(res, 404, 'Not found')
    req.resume()
    return
  }
  if (route === 'page') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      // the token is in the URL; no referrer, nothing loaded from elsewhere
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src blob:; connect-src 'self'"
    })
    res.end(uploadPage(MAX_UPLOAD_BYTES))
    return
  }

  const rejected = rejectUpload(req.headers['content-type'], req.headers['content-length'])
  if (rejected) {
    replyAndClose(req, res, rejected.status, rejected.message)
    return
  }
  // At most 30 MB, so the body is collected in memory: nothing half-written ever lands in the
  // folder, and the bytes are checked before anything is stored.
  const body = await readBody(req, MAX_UPLOAD_BYTES)
  if (body === 'too-large') {
    replyAndClose(req, res, 413, tooLargeMessage())
    return
  }
  if (body === null) return // client went away
  const ext = sniffImageType(body.subarray(0, 16))
  if (!ext) {
    reply(res, 415, 'Nur Fotos (JPEG, HEIC, PNG).')
    return
  }
  let path: string
  do {
    path = join(folder, uploadFileName(new Date(), ++counter, ext))
  } while (existsSync(path))
  // temp name first: the scanner skips hidden files, so it never sees half a file
  const temp = join(folder, `.upload-${randomBytes(6).toString('hex')}.part`)
  try {
    await fs.writeFile(temp, body, { flag: 'wx' })
    await fs.rename(temp, path)
  } catch (error) {
    await fs.rm(temp, { force: true })
    throw error
  }
  reply(res, 201, 'Angekommen.')
  onUpload(path)
}

/** The request body, 'too-large' beyond maxBytes, null if the client aborted. */
function readBody(req: IncomingMessage, maxBytes: number): Promise<Buffer | 'too-large' | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = []
    let size = 0
    let done = false
    const finish = (result: Buffer | 'too-large' | null): void => {
      if (done) return
      done = true
      chunks.length = 0
      resolve(result)
    }
    req.on('data', (chunk: Buffer) => {
      if (done) return
      size += chunk.length
      if (size > maxBytes) {
        req.pause()
        finish('too-large')
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => finish(Buffer.concat(chunks)))
    req.on('error', () => finish(null))
    req.on('close', () => {
      if (!req.complete) finish(null)
    })
  })
}

function reply(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(text)
}

/** Answers and drops the connection, so a refused body is not read any further. */
function replyAndClose(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  text: string
): void {
  res.setHeader('Connection', 'close')
  res.on('finish', () => req.destroy())
  reply(res, status, text)
}
