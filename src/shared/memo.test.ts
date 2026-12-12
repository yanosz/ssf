import { describe, expect, it } from 'vitest'
import { memoize, singleFlight } from './memo'

/** A promise and the functions that settle it. */
function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
} {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('singleFlight', () => {
  it('shares one pending call between parallel callers and starts anew once it settled', async () => {
    let calls = 0
    let current = deferred<number>()
    const shared = singleFlight(() => {
      calls++
      return current.promise
    })
    const both = Promise.all([shared(), shared(), shared()])
    current.resolve(7)
    expect(await both).toEqual([7, 7, 7])
    expect(calls).toBe(1)
    current = deferred<number>()
    const again = shared()
    current.resolve(8)
    expect(await again).toBe(8)
    expect(calls).toBe(2)
  })
  it('does not keep a failure', async () => {
    let calls = 0
    const shared = singleFlight(async () => {
      calls++
      if (calls === 1) throw new Error('kaputt')
      return 'ok'
    })
    await expect(Promise.all([shared(), shared()])).rejects.toThrow('kaputt')
    expect(calls).toBe(1)
    expect(await shared()).toBe('ok')
    expect(calls).toBe(2)
  })
})

describe('memoize', () => {
  it('calls once per key, also for parallel callers', async () => {
    const asked: string[] = []
    const lookup = memoize(async (key: string) => {
      asked.push(key)
      return key.length
    })
    expect(await Promise.all([lookup('22564'), lookup('22564'), lookup('9355')])).toEqual([5, 5, 4])
    expect(await lookup('22564')).toBe(5)
    expect(asked).toEqual(['22564', '9355'])
  })
  it('drops a failed call so the next one tries again', async () => {
    let calls = 0
    const lookup = memoize(async (key: string) => {
      calls++
      if (calls === 1) throw new Error('offline')
      return key
    })
    await expect(lookup('a')).rejects.toThrow('offline')
    expect(await lookup('a')).toBe('a')
    expect(await lookup('a')).toBe('a')
    expect(calls).toBe(2)
  })
})
