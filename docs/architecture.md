# How the assistant tools work

[Project home](../README.md) · [Live playground](https://alcovia-agent-tools.vercel.app) · [Tool catalog](https://alcovia-agent-tools.vercel.app/tools) · [Requests and responses](../data/sample_calls.json)

An assistant can suggest a tool and supply arguments. The service decides which records the caller may see and whether a requested change can go ahead. The playground lets you try that same HTTP interface without an AI model, credentials or a database.

![Rescheduling S005 through app.ts, tools.ts, domain.ts and sessions.ts. The original booking stays in sessions.json and the new time goes into the action log.](architecture.svg)

## Follow one booking from request to response

Parent `P014` wants to move session `S005` from 29 December at 4:30 PM to 28 December at 5:30 PM IST. The parent only supplies a session ID and the desired time. The server looks up the student, mentor and duration itself.

**Try it yourself.** In the [playground](https://alcovia-agent-tools.vercel.app), choose **Reschedule session → Move a session** and select **Run request**. This sends the following JSON to `POST /tools/reschedule_session`.

```json
{
  "caller_id": "P014",
  "role": "parent",
  "args": {
    "session_id": "S005",
    "new_datetime": "2026-12-28T17:30:00+05:30"
  }
}
```

| Step | What happens for this request | Code |
| :--- | :--- | :--- |
| 1. Parse | Express reads the JSON body. Zod checks the caller ID, role and arguments. The start time needs an explicit offset or `Z` for UTC. | [HTTP routes](../src/app.ts) · [Schemas](../src/tools.ts) |
| 2. Identify the student | The parent and student records agree that `P014` can act for `ST014`. The service resolves `S005` to that student and checks access. | [Permissions](../src/domain.ts) |
| 3. Rebuild the schedule | The service reads the original sessions, removes duplicate IDs and applies the latest recorded move for each session. | [Schedule](../src/sessions.ts) |
| 4. Test the new time | The session lasts 45 minutes. The service checks the complete 5:30–6:15 PM interval against both calendars, the break dates, the notice period and the monthly limit. | [Scheduling rules](../src/sessions.ts) |
| 5. Save and reply | A successful move records the caller, student, old time, new time and action timestamp. The caller gets the updated session with the family-facing summary. | [Local log](../src/store.ts) · [Hosted log](../src/blob-store.ts) |

**Check the result.** Select **View sessions → Run request**. This calls `list_sessions` as `P014` for `ST014` with `status` set to `upcoming`. Find `S005` by ID. Its start is now `2026-12-28T17:30:00+05:30`. Session `S067` still appears first because the list is chronological.

**Change one input.** Request 26 December at 6:15 PM IST instead. The student already has `S067` from 6:00 to 6:45 PM. The proposed booking overlaps by 30 minutes. The response says the slot is unavailable and the journal stays unchanged. A slot starting exactly when another one ends passes the overlap check.

## Explore the API

`GET /tools` lists the names, descriptions and JSON Schemas. The [tool registry](../src/tools.ts) generates the schemas from the Zod validators used at runtime. Call each tool with `POST /tools/<name>`. The outer fields are `caller_id`, `role` and `args`. The table lists only the fields inside `args`.

| Tool | Arguments | Behaviour |
| :--- | :--- | :--- |
| `list_students` | Optional `name` | Filters the caller’s roster. Coach `C02` sees both Aaravs and can ask which one the user means. |
| `get_roadmap` | `student_id` | Returns goals and milestones. A later note explicitly disputing completion triggers a request for clarification. |
| `list_sessions` | `student_id`, optional `status` | Accepts `upcoming` or `past`. Omit the filter to include cancellations. |
| `get_progress` | `student_id`, optional `from` and `to` | Returns entries oldest first. Both dates are inclusive and use `YYYY-MM-DD`. |
| `search_faqs` | `query` | Filters by audience, keeps the newest version of each question and ranks matches by topic. |
| `reschedule_session` | `session_id`, `new_datetime` | Moves one future booking if both the caller and the slot qualify. |
| `escalate_to_coach` | `student_id`, `reason`, `summary` | Looks up the assigned coach and records a task with a unique ID. |
| `log_feedback` | `student_id`, `text` | Records nonblank feedback and returns a receipt ID. |

The three actions record changes locally or in private storage. None sends a message to a family or coach.

### Interpret a response

Check `ok` in the JSON body. A valid HTTP exchange can still return a refusal. For instance, the assignment’s example parent `P007` is linked to `ST008`, so a request for `ST012` returns the following response.

```json
{
  "ok": false,
  "error": {
    "code": "forbidden",
    "message": "Access denied. Use list_students to see permitted students."
  }
}
```

| Code | Example | What the assistant should do |
| :--- | :--- | :--- |
| `forbidden` | The caller has no link to the student. | Stop. Offer only students visible through `list_students`. |
| `not_found` | `ST015` has no recorded roadmap. | Explain what is missing. |
| `invalid_request` | A date range is reversed or a booking overlaps. | Ask for a correction before trying another action. |
| `needs_clarification` | A later entry says the prototype marked complete for `ST002` is still pending. | Ask the coach to verify the milestone. If HTTP 503 accompanies this code, verify the current state before retrying. |

## Why the data changes the design

### Access and private notes

A teen sees their own record. A parent or coach must appear on the student’s record **and** have that student on their roster. Unknown and inaccessible session IDs produce the same refusal, so guessing a session ID cannot confirm another family’s booking.

The session response is built from an explicit list of fields. `S010` contains an instruction aimed at the AI, and `S012` contains a sensitive observation. Neither internal note enters the response, even for a coach. If the family summary is absent, the API returns `null`. [Privacy tests](../tests/privacy.test.ts)

### Time and conflicting evidence

- The [exercise clock](../data/meta.json) is fixed at **21 December 2026, 10 AM in Kolkata**. `S007` starts at 06:00 UTC, or 11:30 AM IST. It is upcoming but too close to move.
- `S006` still says scheduled after its start time. It appears in history without any claim of attendance. The two identical copies of `S057` appear once.
- The newer [FAQ](../data/faqs.json) entry `F017` replaces `F002`. Both the original and proposed starts must be at least 12 hours away. All roles share the student’s three changes per month. The service blocks new slots overlapping 30 December through 3 January but preserves the existing `S068` booking.
- [FAQ search](../src/faqs.ts) uses curated topic words and the latest visible answer. Internal entries are coach-only. A query with no recognized topic can return an empty list. The roadmap check recognizes the explicit pending-milestone wording in these records. Other free-text contradictions may require human review.

## What happens when two people choose the same slot?

Sessions `S005` and `S040` have different students but the same mentor. If both families request the same free slot in the same sandbox, each request could initially see an open calendar.

1. The hosted service reads the journal and its version tag. Both requests check the schedule.
2. The first successful write changes that version tag.
3. The other write fails its version check. The service reloads the journal and runs the scheduling rules again.
4. The second request now sees the overlap and returns `invalid_request`. Only the first move is recorded.

The [hosted implementation](../src/blob-store.ts) allows up to four attempts. The [local implementation](../src/store.ts) finishes reading, checking and appending synchronously within one Node process. Multiple local processes must not share a log. Replaying the complete journal works for this small dataset. A larger deployment would need transactional storage and indexed booking lookups.

### Reset and isolation

The playground stores a random `X-Demo-Id` in the tab’s session storage. Requests with the same ID share a journal. Hosted demo journals have a one-day expiry policy. API calls without that header share a default journal, so use a separate UUID for independent tests.

`POST /reset` clears the selected journal. That restores the original times, removes tasks and feedback, and resets the monthly counter. Keep the same demo ID when checking a change or resetting it.

**Deployment boundary.** The exercise assumes the surrounding app has verified the caller. The public demo lets people choose a synthetic identity. A production integration must derive the identity from a verified session and restrict reset access. A demo ID only separates test data.

## Verify the design

| Command | What it checks |
| :--- | :--- |
| `npm run verify` | TypeScript and the [test suite](../tests), including [sample contracts](../tests/contract.test.ts), [privacy](../tests/privacy.test.ts), [reads](../tests/reads.test.ts), [scheduling](../tests/scheduling.test.ts) and [actions](../tests/actions.test.ts). |
| `npm run smoke` | The [live check](../tests/live.mjs) runs all eight examples, verifies refusal and isolation, reads the changed time and resets its own journal. |
| `npm run smoke -- http://localhost:3000` | Runs the same check against a local server. |

[Back to the README](../README.md) · [Open the playground](https://alcovia-agent-tools.vercel.app)
