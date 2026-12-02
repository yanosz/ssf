/**
 * `Promise.all(items.map(work))` with at most `limit` of them running at a time, results in the
 * order of `items`. For work that holds a lot of memory each, e.g. a decoded 12-megapixel
 * picture: one offer had 34 pictures.
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
