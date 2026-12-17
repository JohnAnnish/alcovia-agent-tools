import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import samples from '../data/sample_calls.json' with { type: 'json' }

const base = process.argv[2] || 'https://alcovia-agent-tools.vercel.app'
const sandbox = randomUUID()

async function post(path, input, space = sandbox) {
  const res = await fetch(new URL(path, base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Demo-Id': space },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(15000)
  })
  assert.equal(res.status, 200, path)
  return res.json()
}

async function session(space) {
  const result = await post('/tools/list_sessions', {
    caller_id: 'P014', role: 'parent', args: { student_id: 'ST014', status: 'upcoming' }
  }, space)
  return result.data.sessions.find(s => s.session_id === 'S005').start
}

const tools = await (await fetch(new URL('/tools', base))).json()
assert.deepEqual(tools.map(t => t.name).sort(), samples.map(s => s.tool).sort())
for (const path of ['/data/sessions.json', '/src/domain.ts', '/actions_log.jsonl']) {
  assert.equal((await fetch(new URL(path, base))).status, 404, path)
}
console.log('Tool discovery and private file checks passed')

const original = await session()
const outsider = { caller_id: 'P007', role: 'parent', args: { student_id: 'ST012' } }
assert.equal((await post('/tools/list_sessions', outsider)).error.code, 'forbidden')

try {
  for (const { tool, request, response } of samples) {
    const result = await post('/tools/' + tool, request)
    // The assignment allows any unique ID for these actions.
    for (const key of ['task', 'feedback']) {
      if (result.data?.[key]) {
        const id = key + '_id'
        assert.ok(typeof result.data[key][id] === 'string' && result.data[key][id])
        result.data[key][id] = response.data[key][id]
      }
    }
    assert.deepEqual(result, response, tool)
    console.log('Passed', tool)
  }
  assert.equal(await session(), samples.find(s => s.tool === 'reschedule_session').request.args.new_datetime)
  assert.equal(await session(randomUUID()), original)
} finally {
  assert.ok((await post('/reset', {})).ok)
}
assert.equal(await session(), original)
console.log('Access denial, read after write, isolated state and reset passed')
