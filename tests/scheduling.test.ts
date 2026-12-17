import { expect, test } from 'vitest'
import { client } from './client.js'

const t = client()
const move = (new_datetime: string, session_id = 'S005', caller = 'P014') =>
  t.call('reschedule_session', caller, { session_id, new_datetime })

async function sessions(student_id: string, status?: string) {
  const { data } = await t.call('list_sessions', student_id, { student_id, status })
  return data.sessions as { session_id: string, start: string, status: string }[]
}

test('S007 at 06:00 UTC is still 90 minutes away in the fixture', async () => {
  expect((await sessions('ST007', 'upcoming'))[0].session_id).toBe('S007')
})

test('outdated scheduled flag does not make S006 upcoming or prove attendance', async () => {
  expect(await sessions('ST002', 'upcoming')).toHaveLength(1)
  expect(await sessions('ST002', 'past')).toContainEqual(expect.objectContaining({ session_id: 'S006', status: 'scheduled' }))
})

test('S009 cancellation appears only in the full history', async () => {
  expect(await sessions('ST004')).toContainEqual(expect.objectContaining({ session_id: 'S009' }))
  expect(await sessions('ST004', 'upcoming')).not.toContainEqual(expect.objectContaining({ session_id: 'S009' }))
})

test('the duplicated S057 appears once', async () => {
  expect((await sessions('ST012')).filter(s => s.session_id === 'S057')).toHaveLength(1)
})

test.each([
  ['ST002','S006'], ['ST007','S007'], ['ST010','S008'], ['ST004','S009']
])('refuses past, short-notice, completed or cancelled booking %s / %s', async (id, session) => {
  expect((await move('2026-12-28T10:00:00Z', session, id)).error.code).toBe('invalid_request')
})

test.each([
  ['past', '2026-12-01T17:30:00+05:30'],
  ['no offset', '2026-12-24T17:00:00'],
  ['one minute short of notice', '2026-12-21T21:59:00+05:30'],
  ['invalid date', '2026-02-30T10:00:00Z'],
  ['same instant', '2026-12-29T11:00:00Z'],
  ['overlaps student S067', '2026-12-26T18:15:00+05:30'],
  ['overlaps mentor S040 by one minute', '2026-12-29T17:16:00+05:30'],
  ['crosses start of break', '2026-12-29T23:30:00+05:30'],
  ['last minute of break', '2027-01-03T23:59:00+05:30']
])('rejects %s without a change or a log entry', async (_reason, proposed) => {
  await t.api.post('/reset')
  const before = await sessions('ST014')
  const refusal = await move(proposed)
  expect(refusal.error.code).toBe('invalid_request')
  expect(JSON.stringify(refusal)).not.toMatch(/ST007|S040|S067/)
  expect(t.history()).toEqual([])
  expect(await sessions('ST014')).toEqual(before)
})

test('exactly twelve hours is enough notice for both the new slot and another change', async () => {
  expect((await move('2026-12-21T22:00:00+05:30')).ok).toBe(true)
  expect((await move('2026-12-23T18:00:00+05:30')).ok).toBe(true)
})

test('adjacent slots do not overlap', async () => {
  expect((await move('2026-12-29T17:15:00+05:30')).ok).toBe(true)
})

test('check-in after winter break and UTC conversion', async () => {
  expect((await move('2027-01-03T18:30:00Z')).data.session.start).toBe('2027-01-04T00:00:00+05:30')
})

test('quota is shared across roles, not across students. Reset clears the quota', async () => {
  for (const [day, caller] of [['24','C02'], ['25','ST014'], ['26','P014']]) {
    expect((await move('2026-12-' + day + 'T14:00:00+05:30', 'S005', caller)).ok).toBe(true)
  }
  expect((await move('2026-12-27T09:00:00Z', 'S067')).error.message).toContain('three')
  expect(t.history()).toHaveLength(3)
  expect((await move('2026-12-28T12:00:00Z','S001','ST001')).ok).toBe(true)
  await t.api.post('/reset')
  expect((await move('2026-12-27T09:00:00Z', 'S067')).ok).toBe(true)
})

test('two students cannot book the same mentor in parallel', async () => {
  const time = '2026-12-28T12:00:00Z'
  const results = await Promise.all([move(time), move(time, 'S040', 'ST007')])
  expect(results.map(r => r.ok).sort()).toEqual([false,true])
  expect(t.history()).toHaveLength(1)
})

test('successful action survives a restart and reset restores the original sort order', async () => {
  const before = await sessions('ST014','upcoming')
  const newTime = '2026-12-23T12:00:00+05:30'
  const result = await move(newTime)
  expect(result.data.session).toMatchObject({ session_id: 'S005', start: newTime })
  expect(t.history()).toEqual([expect.objectContaining({
    caller_id: 'P014', student_id: 'ST014', session_id: 'S005', new_datetime: newTime,
    old_datetime: '2026-12-29T16:30:00+05:30', timestamp: '2026-12-21T10:00:00+05:30'
  })])
  t.restart()
  expect((await sessions('ST014','upcoming'))[0]).toEqual(result.data.session)
  await t.api.post('/reset').expect(200)
  expect(await sessions('ST014','upcoming')).toEqual(before)
  expect(t.history()).toEqual([])
})

test('a demo reset cannot affect the shared API and vice versa', async () => {
  const demo = '29bd8aab-e203-4ab3-b09b-e405af558a7c'
  const args = { student_id: 'ST014', status: 'upcoming' }
  const list = () => t.post('list_sessions', { caller_id: 'P014', role: 'parent', args }).set('X-Demo-Id', demo)
  const before = (await list()).body
  await move('2026-12-23T12:00:00+05:30')
  expect((await list()).body).toEqual(before)
  await t.api.post('/reset').set('X-Demo-Id', demo)
  expect(t.history()).toHaveLength(1)
})
