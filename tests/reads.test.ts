import { expect, test } from 'vitest'
import { client } from './client.js'
import faqs from '../data/faqs.json' with { type: 'json' }

const t = client()

test('disputed prototype milestone requires clarification', async () => {
  expect((await t.call('get_roadmap', 'ST002', { student_id: 'ST002' })).error.code).toBe('needs_clarification')
})

test('missing plan and empty history are different outcomes', async () => {
  const args = { student_id: 'ST015' }
  expect((await t.call('get_roadmap', 'ST015', args)).error.code).toBe('not_found')
  expect((await t.call('get_progress', 'ST015', args)).data.entries).toEqual([])
})

test('a paused student can read their history', async () => {
  expect((await t.call('get_progress', 'ST013', { student_id: 'ST013' })).data.entries.length).toBeGreaterThan(0)
})

test('progress is sorted even when L003 appears after a later entry', async () => {
  const { data } = await t.call('get_progress', 'ST001', { student_id: 'ST001' })
  const dates = data.entries.map((e: { date: string }) => e.date)
  expect(dates).toEqual([...dates].sort())
  expect(JSON.stringify(data)).not.toContain('logged_by')
})

test.each([
  [{ from: '2026-12-10', to: '2026-12-10' }, ['L047']],
  [{ from: '2026-12-17' }, ['L048']],
  [{ to: '2026-11-06' }, ['L045']],
  [{ to: '2020-01-01' }, []]
] as const)('progress includes boundaries %#', async (bounds, expected) => {
  const { data } = await t.call('get_progress', 'P012', { student_id: 'ST012', ...bounds })
  expect(data.entries.map((e: { log_id: string }) => e.log_id)).toEqual(expected)
})

test.each([{ from: '2026-02-29' }, { to: 'yesterday' }, { from: '2026-12-08', to: '2026-12-01' }])('invalid date range %#', async range => {
  expect((await t.call('get_progress', 'ST001', { student_id: 'ST001', ...range })).error.code).toBe('invalid_request')
})

const search = async (query: string, id = 'ST001') => (await t.call('search_faqs', id, { query })).data.results

test('all canonical questions resolve to the latest visible version', async () => {
  for (const faq of faqs) {
    const current = faqs.filter(f => f.question === faq.question).sort((a,b) => b.updated_at.localeCompare(a.updated_at))[0]
    const results = await search(faq.question, 'C01')
    expect(results.map((r: { faq_id: string }) => r.faq_id)).toEqual([current.faq_id])
  }
})

test.each([
  ['REFUND please', 'F018'], ['can I postpone my meeting?', 'F017'], ['mentor session length', 'F004'],
  ['winter holiday dates', 'F016'], ['pay using UPI?', 'F014'], ['sibling discount', 'F015'],
  ['How to switch mentor?', 'F010'], ['WhatsApp support hours', 'F022'], ['student privacy', 'F019'],
  ['Can I change my session timing?', 'F017'], ['How long do I have to get a refund?', 'F018'],
  ['Can my second child get a discount?', 'F015'], ['What is Alcovia?', 'F001']
])('ranks %s first', async (query, id) => {
  expect((await search(query))[0].faq_id).toBe(id)
})

test.each(['ST003','P003'])('internal answers stay hidden from %s', async id => {
  expect(await search('retention discount', id)).toEqual([])
  expect(await search('escalation SLA', id)).toEqual([])
  expect(await search('How much discount can a coach offer?', id)).toEqual([])
})

test('a coach can find the internal discount policy using ordinary wording', async () => {
  expect((await search('What discount can a coach offer?', 'C02'))[0].faq_id).toBe('F020')
})

test.each(['World Cup', '???', 'what colour is my mentor’s car?', 'how long is a football match?', 'can I change my password?'])('no unsupported answer for %s', async query => {
  expect(await search(query)).toEqual([])
})
