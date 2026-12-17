import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { afterEach, beforeEach } from 'vitest'
import { createApp } from '../src/app.js'
import { decode, fileStore } from '../src/store.js'

export function client() {
  let dir: string
  let api: ReturnType<typeof request>
  function restart() {
    api = request(createApp(fileStore(dir)))
  }
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'alcovia-test-'))
    restart()
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  function post(name: string, input: object) {
    return api.post('/tools/' + name).send(input)
  }
  async function call(name: string, caller_id: string, args: object = {}) {
    const role = caller_id.startsWith('P') ? 'parent' : caller_id.startsWith('C') ? 'coach' : 'teen'
    return (await post(name, { caller_id, role, args }).expect(200)).body
  }
  return {
    get api() { return api }, post, call, restart,
    history: () => decode(readFileSync(join(dir, 'actions_log.jsonl'), 'utf8'))
  }
}
