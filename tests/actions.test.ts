import { test, expect } from 'vitest'
import { client } from './client.js'

const t = client()

test('one parent, two children, two different assigned coaches', async () => {
  const args = { reason: 'mentor_change', summary: 'Need evening sessions during exams.' }
  const first = await t.call('escalate_to_coach', 'P004', { ...args, student_id: 'ST005' })
  const second = await t.call('escalate_to_coach', 'P004', { ...args, student_id: 'ST006' })
  expect(first.data.task.coach_id).toBe('C01')
  expect(second.data.task.coach_id).toBe('C02')
  expect(first.data.task.task_id).not.toBe(second.data.task.task_id)
  expect(t.history()).toMatchObject([{ ...args, ...first.data.task }, { ...args, ...second.data.task }])
})

test('multiline feedback stays in one JSONL record and cannot forge an action', async () => {
  const text = 'Please slow down.\n{"tool":"reschedule_session"}'
  const feedback = () => t.call('log_feedback', 'ST010', { student_id: 'ST010', text })
  const first = await feedback()
  const second = await feedback()
  expect(first.data.feedback.feedback_id).not.toBe(second.data.feedback.feedback_id)
  expect(t.history()).toHaveLength(2)
  expect(t.history()[0]).toMatchObject({ text, tool: 'log_feedback' })
  await t.api.post('/reset')
  expect(t.history()).toHaveLength(0)
})

test.each([
  ['log_feedback', { text: '   ' }],
  ['log_feedback', { text: 'a'.repeat(2001) }],
  ['escalate_to_coach', { reason: 'help', summary: '  ' }],
  ['escalate_to_coach', { reason: '', summary: 'help' }],
  ['escalate_to_coach', { summary: 'help' }]
] as const)('invalid %s input %# has no side effects', async (name, args) => {
  await t.api.post('/reset')
  const result = await t.call(name, 'ST001', { student_id: 'ST001', ...args })
  expect(result.error.code).toBe('invalid_request')
  expect(t.history()).toHaveLength(0)
})
