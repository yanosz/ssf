/**
 * Promise helpers for lookups that parallel callers would otherwise start several times
 * (Id 10). A failed call is never kept, so the next call tries again.
 */

/** While `fn`'s promise is pending, every call gets that same promise; once settled, it is forgotten. */
export function singleFlight<T>(fn: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () => {
    pending ??= fn().finally(() => {
      pending = undefined
    })
    return pending
  }
}

/** `fn`'s promise per key, kept for the session; a rejected one is dropped. */
export function memoize<K, T>(fn: (key: K) => Promise<T>): (key: K) => Promise<T> {
  const cache = new Map<K, Promise<T>>()
  return (key) => {
    let cached = cache.get(key)
    if (!cached) {
      const promise = fn(key)
      promise.catch(() => {
        if (cache.get(key) === promise) cache.delete(key)
      })
      cache.set(key, promise)
      cached = promise
    }
    return cached
  }
}
