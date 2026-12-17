import { expect, test } from 'vitest'
import samples from '../data/sample_calls.json' with { type: 'json' }
import { client } from './client.js'

const t = client()

for (const { tool, request, response } of samples) {
  test('assignment example /' + tool, async () => {
    const { body } = await t.post(tool, request).expect(200)
    const expected = structuredClone(response)
    if (expected.data.task) expected.data.task.task_id = expect.stringMatching(/.+/)
    if (expected.data.feedback) expected.data.feedback.feedback_id = expect.stringMatching(/.+/)
    expect(body).toEqual(expected)
  })
}

test('discover exactly eight tools with strict argument schemas and descriptions', async () => {
  const { body } = await t.api.get('/tools').expect(200)
  expect(body.map((tool: { name: string }) => tool.name).sort()).toEqual(samples.map(s => s.tool).sort())
  for (const { description, parameters } of body) {
    expect(description.length).toBeGreaterThan(60)
    expect(parameters).toMatchObject({ type: 'object', additionalProperties: false })
    expect(parameters.properties).not.toHaveProperty('role')
    expect(parameters.properties).not.toHaveProperty('caller_id')
  }
})

test.each([
  {}, { role: 'teen', args: {} }, { role: 'admin', caller_id: 'C01', args: {} },
  { role: 'teen', caller_id: 'ST001', args: null }, { role: 'teen', caller_id: 'ST001', args: [] },
  { role: 'parent', caller_id: 'P001', args: { role: 'coach' } }
])('reject malformed envelope or unexpected fields %#', async input => {
  const { body } = await t.post('list_students', input)
  expect(body.error.code).toBe('invalid_request')
})

test('malformed JSON never returns HTML or a stack trace', async () => {
  const { body } = await t.api.post('/tools/list_students').type('json').send('{').expect(400)
  expect(body.error.code).toBe('invalid_request')
  expect(JSON.stringify(body)).not.toContain('SyntaxError')
})

test.each(['unknown', 'constructor', 'toString'])('unknown tool %s', async name => {
  expect((await t.call(name, 'ST001')).error.code).toBe('not_found')
})

test.each(['/actions_log.jsonl', '/data/parents.json', '/.env.local', '/src/domain.ts'])('no static access to %s', async path => {
  await t.api.get(path).expect(404)
})

test('an invalid sandbox cannot reach the file store', async () => {
  await t.api.post('/reset').set('X-Demo-Id', '../..').expect(({ body }) => {
    expect(body.error.code).toBe('invalid_request')
  })
})
