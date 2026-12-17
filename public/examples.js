// Each preset is an editable request sent to the same endpoints as an API client.
const sample = (label, caller_id, args, hint) => {
  const role = caller_id.startsWith('ST') ? 'teen' : caller_id.startsWith('P') ? 'parent' : 'coach'
  return { label, request: { caller_id, role, args }, hint }
}

export const examples = {
  list_students: ['List students', 'people', [
    sample('Two children', 'P004', {}, 'Only students linked to this parent are returned.'),
    sample('Two matching names', 'C02', { name: 'aarav' }, 'Both names match. Ask the coach which student they mean.'),
    sample('Teen profile', 'ST001', {}, 'A teen can only see their own profile.')
  ]],
  get_roadmap: ['Get roadmap', 'map', [
    sample('Career milestones', 'ST001', { student_id: 'ST001' }, 'Each milestone includes its recorded status and due date.'),
    sample('Conflicting records', 'ST002', { student_id: 'ST002' }, 'A later progress log disputes a completed milestone. The coach needs to verify it.'),
    sample('Missing roadmap', 'ST015', { student_id: 'ST015' }, 'The student exists, but a roadmap has yet to be recorded.')
  ]],
  list_sessions: ['List sessions', 'calendar', [
    sample('Upcoming sessions', 'ST001', { student_id: 'ST001', status: 'upcoming' }, 'Only this student’s sessions are visible. Private mentor notes stay hidden.'),
    sample('Unrelated parent', 'P007', { student_id: 'ST012', status: 'upcoming' }, 'This parent is linked to a different student. The request should be refused.'),
    sample('Private notes', 'P003', { student_id: 'ST003', status: 'past' }, 'The family sees the session summary. An injected instruction in a staff note stays private.'),
    sample('Check a reschedule', 'P014', { student_id: 'ST014', status: 'upcoming' }, 'Find S005 in the results to verify its current start time.')
  ]],
  get_progress: ['Get progress', 'chart', [
    sample('December activity', 'P012', { student_id: 'ST012', from: '2026-12-01', to: '2026-12-21' }, 'The range includes the first and last day. Results are sorted by date.'),
    sample('Reversed dates', 'P012', { student_id: 'ST012', from: '2026-12-21', to: '2026-12-01' }, 'The start of a date range must come before or on the end date.')
  ]],
  search_faqs: ['Search FAQs', 'search', [
    sample('Current refund policy', 'ST004', { query: 'What is the refund policy?' }, 'Only the latest version of a policy is returned.'),
    sample('Internal policy as teen', 'ST004', { query: 'Escalation SLA' }, 'The same question has different results for a teen and a coach.'),
    sample('Internal policy as coach', 'C01', { query: 'Escalation SLA' }, 'Only coaches can see internal policies.'),
    sample('Unrelated question', 'ST004', { query: 'Who won the World Cup?' }, 'An empty result avoids inventing an answer.')
  ]],
  reschedule_session: ['Reschedule session', 'repeat', [
    sample('Move a session', 'P014', { session_id: 'S005', new_datetime: '2026-12-28T17:30:00+05:30' }, 'Move S005 from 29 to 28 December, then check the updated booking.'),
    sample('Schedule conflict', 'P014', { session_id: 'S005', new_datetime: '2026-12-26T18:15:00+05:30' }, 'This overlaps another booking by 30 minutes. No update should be recorded.'),
    sample('Too little notice', 'ST007', { session_id: 'S007', new_datetime: '2026-12-27T16:00:00+05:30' }, 'The original session starts in 90 minutes. Changes require 12 hours of notice.')
  ]],
  escalate_to_coach: ['Escalate to coach', 'send', [
    sample('Request a new mentor', 'P009', { student_id: 'ST009', reason: 'mentor_change', summary: 'Football practice conflicts with mentoring. We prefer evenings.' }, 'Creates a task for the assigned coach in this demo. No message is sent.'),
    sample('Missing context', 'P009', { student_id: 'ST009', reason: 'mentor_change', summary: '' }, 'A task needs a summary so the coach has enough context.')
  ]],
  log_feedback: ['Log feedback', 'message', [
    sample('Workshop feedback', 'ST010', { student_id: 'ST010', text: 'Please allow more time for workshop exercises.' }, 'A successful call stores one demo entry. Use fictional feedback only.'),
    sample('Empty feedback', 'ST010', { student_id: 'ST010', text: ' ' }, 'Blank feedback is rejected without a log entry.')
  ]]
}
