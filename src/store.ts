import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Event, Operation } from './domain.js'

export interface Store {
  run(space: string, operation: Operation): Promise<object>
  reset(space: string): Promise<void>
}

export function decode(lines: string): Event[] {
  return lines.split('\n').filter(Boolean).map(line => JSON.parse(line))
}

// One local Node process. Synchronous read/check/append keeps competing requests
// from both claiming the same slot. The original fixtures are never mutated.
export function fileStore(root: string): Store {
  function path(space: string) {
    const dir = space ? join(root, '.sandboxes', space) : root
    return join(dir, 'actions_log.jsonl')
  }

  return {
    async run(space, operation) {
      const log = path(space)
      const history = existsSync(log) ? readFileSync(log, 'utf8') : ''
      const { data, event } = operation(decode(history))
      if (event) {
        mkdirSync(dirname(log), { recursive: true })
        appendFileSync(log, JSON.stringify(event) + '\n', { mode: 0o600 })
      }
      return data
    },
    async reset(space) {
      const log = path(space)
      mkdirSync(dirname(log), { recursive: true })
      writeFileSync(log, '', { mode: 0o600 })
    }
  }
}
