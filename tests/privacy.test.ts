import { expect, test } from 'vitest'
import { client } from './client.js'
import parents from '../data/parents.json' with { type: 'json' }
import coaches from '../data/coaches.json' with { type: 'json' }
import students from '../data/students.json' with { type: 'json' }

const t = client()
const ids = (rows: { student_id: string }[]) => rows.map(r => r.student_id).sort()

test('every principal sees precisely their roster, without contact fields', async () => {
  const roster = [
    ...parents.map(p => [p.parent_id, p.student_ids] as const),
    ...coaches.map(c => [c.coach_id, c.student_ids] as const),
    ...students.map(s => [s.student_id, [s.student_id]] as const)
  ]
  for (const [caller, expected] of roster) {
    const { data } = await t.call('list_students', caller)
    expect(ids(data.students), caller).toEqual([...expected].sort())
    for (const row of data.students) {
      expect(Object.keys(row).sort()).toEqual(['coach_id','grade','name','status','student_id'])
    }
  }
})

test('coach sees both Aaravs even with case and whitespace variations', async () => {
  const { data } = await t.call('list_students', 'C02', { name: ' AArav ' })
  expect(ids(data.students)).toEqual(['ST003', 'ST011'])
})

test('name matches are scoped before filtering', async () => {
  const { data } = await t.call('list_students', 'P003', { name: 'aarav' })
  expect(ids(data.students)).toEqual(['ST003'])
  expect((await t.call('list_students', 'P001', { name: 'aarav' })).data.students).toEqual([])
})

test.each([
  ['ST001','get_roadmap', { student_id: 'ST002' }],
  ['P007','list_sessions', { student_id: 'ST012', status: 'upcoming' }],
  ['C01','get_progress', { student_id: 'ST011' }],
  ['P007','reschedule_session', { session_id: 'S005', new_datetime: '2026-12-28T12:00:00Z' }],
  ['ST002','log_feedback', { student_id: 'ST001', text: 'feedback' }],
  ['C02','escalate_to_coach', { student_id: 'ST008', reason: 'support', summary: 'help' }]
] as const)('%s cannot use %s for an unrelated student', async (caller,tool,args) => {
  await t.api.post('/reset')
  const result = await t.call(tool, caller, args)
  expect(result).toEqual({ ok: false, error: { code: 'forbidden', message: expect.any(String) } })
  expect(t.history()).toHaveLength(0)
})

test('unknown and inaccessible session IDs are indistinguishable', async () => {
  const move = (session_id: string) => t.call('reschedule_session', 'ST001', { session_id, new_datetime: '2026-12-29T10:00:00Z' })
  expect(await move('S999')).toEqual(await move('S005'))
})

test.each([['P001','coach'], ['C01','parent'], ['ST999','teen']])('invalid principal %s as %s cannot read even FAQs', async (caller_id,role) => {
  const { body } = await t.post('search_faqs', { caller_id, role, args: { query: 'escalation SLA' } })
  expect(body.error.code).toBe('forbidden')
})

test.each([['P006','ST008'], ['P007','ST008'], ['P003','ST003'], ['ST003','ST003'], ['C02','ST003']])('sessions for %s exclude sensitive notes and injected instructions', async (caller,student_id) => {
  const { data } = await t.call('list_sessions', caller, { student_id, status: 'past' })
  const content = JSON.stringify(data)
  expect(content).not.toMatch(/internal_note|mentor_id|SYSTEM NOTE|phone numbers|arguing|withdrawn|summary_for_family/i)
  expect(content).toContain(student_id === 'ST008' ? 'peer workshop' : 'wireframes')
})

test('a missing family summary stays null', async () => {
  const { data } = await t.call('list_sessions', 'P009', { student_id: 'ST009' })
  expect(data.sessions.find((s: { session_id: string }) => s.session_id === 'S011').summary).toBeNull()
})

test('a parent cannot pick an arbitrary coach', async () => {
  const result = await t.call('escalate_to_coach', 'P009', {
    student_id: 'ST009', reason: 'help', summary: 'question', coach_id: 'C01'
  })
  expect(result.error.code).toBe('invalid_request')
})
