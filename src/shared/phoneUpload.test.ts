import { describe, expect, it } from 'vitest'
import {
  MAX_UPLOAD_BYTES,
  appendSelection,
  lanAddress,
  matchRoute,
  rejectUpload,
  sameSecret,
  serverErrorText,
  sniffImageType,
  uploadFileName,
  uploadHost,
  uploadUrl
} from './phoneUpload'

const loopback = { address: '127.0.0.1', family: 'IPv4', internal: true }
const ipv6 = { address: 'fe80::1', family: 'IPv6', internal: false }
const linkLocal = { address: '169.254.3.4', family: 'IPv4', internal: false }
const wifi = { address: '192.168.42.17', family: 'IPv4', internal: false }

describe('uploadHost', () => {
  it('prefers the Bonjour name', () => {
    expect(uploadHost('MacBook-Pro-von-Jan.local', [loopback, wifi])).toBe(
      'MacBook-Pro-von-Jan.local'
    )
  })
  it('falls back to the first LAN IPv4 address', () => {
    expect(uploadHost('jans-mac.fritz.box', [loopback, ipv6, linkLocal, wifi])).toBe(
      '192.168.42.17'
    )
    expect(uploadHost('mac', [{ ...wifi, family: 4 }])).toBe('192.168.42.17')
  })
  it('is null without a network', () => {
    expect(uploadHost('mac', [loopback, ipv6, linkLocal])).toBeNull()
    expect(lanAddress([])).toBeNull()
  })
})

describe('uploadUrl', () => {
  it('builds the bookmarkable URL', () => {
    expect(uploadUrl('mac.local', 47853, 'abc')).toBe('http://mac.local:47853/u/abc')
  })
})

describe('matchRoute', () => {
  const token = 'Zx8_secret-token'
  it('serves the page and takes uploads behind the token', () => {
    expect(matchRoute('GET', `/u/${token}`, token)).toBe('page')
    expect(matchRoute('GET', `/u/${token}/?from=homescreen`, token)).toBe('page')
    expect(matchRoute('POST', `/u/${token}`, token)).toBe('upload')
  })
  it('rejects wrong tokens, other paths and methods', () => {
    expect(matchRoute('GET', '/u/wrong', token)).toBeNull()
    expect(matchRoute('GET', `/u/${token}x`, token)).toBeNull()
    expect(matchRoute('GET', `/u/${token}/../etc`, token)).toBeNull()
    expect(matchRoute('GET', '/', token)).toBeNull()
    expect(matchRoute('GET', `/x/${token}`, token)).toBeNull()
    expect(matchRoute('PUT', `/u/${token}`, token)).toBeNull()
    expect(matchRoute('GET', undefined, token)).toBeNull()
  })
  it('never matches an empty token', () => {
    expect(matchRoute('GET', '/u/', '')).toBeNull()
  })
})

describe('sameSecret', () => {
  it('compares exactly', () => {
    expect(sameSecret('abc', 'abc')).toBe(true)
    expect(sameSecret('abc', 'abd')).toBe(false)
    expect(sameSecret('abc', 'abcd')).toBe(false)
    expect(sameSecret('', 'a')).toBe(false)
  })
})

describe('rejectUpload', () => {
  it('lets pictures and unlabelled bodies through', () => {
    for (const type of ['image/jpeg', 'image/heic', 'IMAGE/PNG', 'image/heif', '', undefined]) {
      expect(rejectUpload(type, '1000')).toBeNull()
    }
    expect(rejectUpload('application/octet-stream', undefined)).toBeNull()
  })
  it('refuses other types', () => {
    expect(rejectUpload('video/quicktime', '1000')?.status).toBe(415)
    expect(rejectUpload('text/html', '1000')?.status).toBe(415)
    expect(rejectUpload('multipart/form-data; boundary=x', '1000')?.status).toBe(415)
  })
  it('refuses oversized and empty bodies before reading them', () => {
    expect(rejectUpload('image/jpeg', String(MAX_UPLOAD_BYTES + 1))?.status).toBe(413)
    expect(rejectUpload('image/jpeg', String(MAX_UPLOAD_BYTES))).toBeNull()
    expect(rejectUpload('image/jpeg', '0')?.status).toBe(400)
  })
})

describe('sniffImageType', () => {
  const bytes = (...values: (number | string)[]): Uint8Array =>
    Uint8Array.from(
      values.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v]))
    )
  it('recognises JPEG, PNG and HEIC/HEIF by their first bytes', () => {
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe1))).toBe('jpg')
    expect(sniffImageType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('png')
    expect(sniffImageType(bytes(0, 0, 0, 0x18, 'ftypheic', 0, 0))).toBe('heic')
    expect(sniffImageType(bytes(0, 0, 0, 0x18, 'ftypmif1'))).toBe('heif')
  })
  it('refuses everything else', () => {
    expect(sniffImageType(bytes('<html>'))).toBeNull()
    expect(sniffImageType(bytes(0, 0, 0, 0x18, 'ftypqt  '))).toBeNull() // QuickTime video
    expect(sniffImageType(bytes(0, 0, 0, 0x18, 'ftypavif'))).toBeNull()
    expect(sniffImageType(bytes(0xff, 0xd8))).toBeNull()
    expect(sniffImageType(new Uint8Array())).toBeNull()
  })
})

describe('uploadFileName', () => {
  it('is arrival time plus counter, in local time', () => {
    expect(uploadFileName(new Date(2026, 10, 28, 9, 5, 7), 7, 'heic')).toBe(
      'phone-20261128-090507-007.heic'
    )
    expect(uploadFileName(new Date(2026, 0, 1, 23, 59, 59), 1234, 'jpg')).toBe(
      'phone-20260101-235959-234.jpg'
    )
  })
})

describe('appendSelection', () => {
  it('appends new pictures once, keeping the existing order', () => {
    expect(appendSelection(['a', 'b'], ['c', 'a', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd'])
    expect(appendSelection([], [])).toEqual([])
  })
})

describe('serverErrorText', () => {
  it('explains a busy port and anything else in plain German', () => {
    expect(serverErrorText('EADDRINUSE')).toContain('Port 47853')
    expect(serverErrorText('EACCES')).toContain('(EACCES)')
    expect(serverErrorText(undefined)).toContain('SSF neu starten')
  })
  it('says it in Norwegian in a finn.no offer (Id 40)', () => {
    expect(serverErrorText('EADDRINUSE', 'nb')).toBe(
      'Mottaket for mobilen (port 47853) er allerede i bruk, sannsynligvis kjører SSF to ganger. ' +
        'Avslutt den andre SSF og start denne på nytt.'
    )
    expect(serverErrorText('EACCES', 'nb')).toBe(
      'Mottaket for mobilen har ikke startet (EACCES). Start SSF på nytt.'
    )
  })
})
