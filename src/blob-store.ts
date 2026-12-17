import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { decode, type Store } from './store.js'
import type { Operation } from './domain.js'

const options = { access: 'private', addRandomSuffix: false, contentType: 'application/x-ndjson' } as const

// A private JSONL object per demo. Retry the entire decision against the latest
// schedule on a concurrent change, never just the write with stale approvals.
async function update(space: string, operation?: Operation): Promise<object> {
  const key = (space || 'default') + '/actions_log.jsonl'
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await get(key, { access: 'private', useCache: false })
    const history = current ? await new Response(current.stream).text() : ''
    const result = operation?.(decode(history))
    if (result && !result.event) return result.data
    const next = result ? history + JSON.stringify(result.event) + '\n' : ''
    try {
      // The Blob SDK rejects an empty string. A zero-byte object is a valid empty journal.
      await put(key, next || Buffer.alloc(0), {
        ...options, allowOverwrite: Boolean(current), ifMatch: current?.blob.etag,
        ...(space ? { ttlDays: 1 } : {})
      })
      return result?.data ?? {}
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) continue
      // A competing writer may have created the first version.
      if (!current && error instanceof Error && /already exists/i.test(error.message)) continue
      throw error
    }
  }
  throw new Error('Concurrent changes prevented a consistent write.')
}

export const blobStore: Store = {
  run: update,
  async reset(space) { await update(space) }
}
