import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import roadmaps from '../data/roadmaps.json' with { type: 'json' }
import logs from '../data/progress_logs.json' with { type: 'json' }
import meta from '../data/meta.json' with { type: 'json' }
import { authorize, envelope, invalid, normalize, parse, profile, Refusal,
  type Access, type Event, type Operation, type Outcome } from './domain.js'
import { listSessions, reschedule } from './sessions.js'
import { searchFaqs } from './faqs.js'

const text = (max: number) => z.string().trim().min(1).max(max)
const student_id = text(64).describe('Exact student_id returned by list_students. Never guess from a name.')
const date = z.iso.date().describe('Inclusive calendar date in YYYY-MM-DD format (Asia/Kolkata).')

function tool<T extends z.ZodType>(
  description: string, schema: T,
  handle: (access: Access, args: z.output<T>, events: readonly Event[]) => Outcome
) {
  return {
    description,
    parameters: z.toJSONSchema(schema, { target: 'draft-7' }),
    prepare(access: Access, input: unknown): Operation {
      const args = parse(schema, input)
      return events => handle(access, args, events)
    }
  }
}

const tools = {
  list_students: tool(
    'Find students this signed-in caller may act for. Optionally filter by part of a name. If several match, ask which student before using an ID. An empty list means no visible match.',
    z.strictObject({ name: text(100).describe('Case-insensitive name fragment.').optional() }),
    ({ visible }, { name }) => {
      const matched = name ? visible.filter(s => normalize(s.name).includes(normalize(name))) : visible
      return { data: { students: matched.map(profile) } }
    }
  ),
  get_roadmap: tool(
    'Read dated goals, milestone statuses and due dates. On not_found there is no plan to report. On needs_clarification, the records disagree. Ask the coach to verify progress.',
    z.strictObject({ student_id }),
    (access, { student_id }) => {
      access.student(student_id)
      const plan = roadmaps.find(p => p.student_id === student_id)
      if (!plan) throw new Refusal('not_found', 'No roadmap is recorded for this student.')
      const later = logs.filter(log => log.student_id === student_id && log.date > plan.updated_at)
      for (const goal of plan.goals) {
        for (const milestone of goal.milestones) {
          const pending = "'" + milestone.title + "' is still pending"
          if (milestone.status === 'done' && later.some(log => log.text.includes(pending))) {
            throw new Refusal('needs_clarification', 'A newer progress entry disputes completion of ' +
              milestone.title + '. Confirm with the coach before reporting its status.')
          }
        }
      }
      return { data: plan }
    }
  ),
  list_sessions: tool(
    'List sessions earliest first. Use upcoming for the next booking, past for history, or omit status for all records including cancellations. Past times alone do not prove attendance. Never infer missing notes.',
    z.strictObject({ student_id, status: z.enum(['upcoming', 'past']).optional() }),
    (access, { student_id, status }, events) => {
      access.student(student_id)
      return { data: { sessions: listSessions(student_id, status, events) } }
    }
  ),
  get_progress: tool(
    'Read dated progress entries, oldest first. Use optional inclusive bounds. Empty entries mean no observation in that period. They do not imply that the student made no progress.',
    z.strictObject({ student_id, from: date.optional(), to: date.optional() }),
    (access, { student_id, from, to }) => {
      access.student(student_id)
      if (from && to && from > to) invalid('from must be on or before to.')
      const entries = logs.filter(l => l.student_id === student_id && (!from || l.date >= from) && (!to || l.date <= to))
        .sort((a,b) => a.date.localeCompare(b.date))
        .map(({ log_id, student_id, date, text }) => ({ log_id, student_id, date, text }))
      return { data: { entries } }
    }
  ),
  search_faqs: tool(
    'Look up current programme rules or common questions for this audience. Ask one specific question. If results are empty, say the FAQ does not support an answer. This tool takes no action.',
    z.strictObject({ query: text(500).describe('A programme question or topic such as refund policy.') }),
    ({ caller }, { query }) => ({ data: { results: searchFaqs(caller.role, query) } })
  ),
  reschedule_session: tool(
    'Move one confirmed future booking. First resolve the exact session with list_sessions and confirm the new time and time zone. For invalid_request explain the scheduling constraint. Never retry another slot without consent.',
    z.strictObject({
      session_id: text(64).describe('Exact session_id from list_sessions.'),
      new_datetime: z.iso.datetime({ offset: true }).describe('ISO 8601 with Z or a numeric UTC offset such as +05:30.')
    }),
    (access, { session_id, new_datetime }, events) => reschedule(access, session_id, new_datetime, events)
  ),
  escalate_to_coach: tool(
    'Create a task for the assigned coach when human help is requested. Confirm the issue first. Include only relevant facts. A task ID confirms recording, not delivery or resolution.',
    z.strictObject({
      student_id, reason: text(100).describe('Short reason such as mentor_change.'),
      summary: text(2000).describe('What happened and what the student or family wants the coach to do.')
    }),
    (access, { student_id, reason, summary }) => {
      const { coach_id } = access.student(student_id)
      const task = { task_id: 'T-' + randomUUID(), student_id, coach_id, reason }
      return { data: { task }, event: { ...access.caller, ...task, tool: 'escalate_to_coach', timestamp: meta.now, summary } }
    }
  ),
  log_feedback: tool(
    'Record feedback or a complaint for an authorized student. Use the caller’s own words. A feedback ID confirms storage only. Use escalate_to_coach separately if human follow-up is requested.',
    z.strictObject({ student_id, text: text(2000).describe('Non-empty feedback, without unrelated personal details.') }),
    (access, { student_id, text }) => {
      access.student(student_id)
      const feedback = { feedback_id: 'FB-' + randomUUID(), student_id }
      return { data: { feedback }, event: { ...access.caller, ...feedback, tool: 'log_feedback', timestamp: meta.now, text } }
    }
  )
}

export const catalog = Object.entries(tools).map(([name, { description, parameters }]) => ({
  name, description: description + ' On forbidden, stop and respect the caller’s access.', parameters
}))

export function prepare(name: string, input: unknown) {
  if (!Object.hasOwn(tools, name)) throw new Refusal('not_found', 'Unknown tool. See GET /tools.')
  const { caller_id, role, args } = parse(envelope, input)
  return tools[name as keyof typeof tools].prepare(authorize({ caller_id, role }), args)
}
