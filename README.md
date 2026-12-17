# Alcovia assistant tools

[![API checks](https://github.com/JohnAnnish/alcovia-agent-tools/actions/workflows/check.yml/badge.svg)](https://github.com/JohnAnnish/alcovia-agent-tools/actions/workflows/check.yml)

**[Live API playground](https://alcovia-agent-tools.vercel.app) · [Tool schemas](https://alcovia-agent-tools.vercel.app/tools) · [Sample requests](data/sample_calls.json)**

Eight TypeScript tools for the [Alcovia take-home](https://github.com/gaurav-alcovia/sde-intern-take-home/blob/main/ASSIGNMENT.md). Choose a tool and example, then select **Run request**. Try **Reschedule session** to move S005. Select **View sessions** and run the new request to verify the change. Try **List sessions → Unrelated parent → Run request** to see a refusal.

### Run and verify

From a fresh clone with Node 22.14+ and npm, run `npm run demo`. This installs locked dependencies and starts Express at [localhost:3000](http://localhost:3000). Use `npm start` on subsequent runs. Set `PORT` to change the port. No secrets, model or database required.

- `npm run verify` checks types and runs Vitest against temporary journals.
- `npm run smoke` exercises the public deployment in a new sandbox. Append `-- http://localhost:3000` to target a local server.
- `GET /tools` describes each tool. The Zod validators for `POST /tools/<name>` also generate its JSON Schema. `POST /reset` clears the action journal and restores the fixtures.

### Decisions from the data

- **Trust boundary.** The exercise assumes an authenticated caller and role. Both are editable in this synthetic demo. Real deployments must derive them from a verified session and restrict reset. Use fictional data only. Relationships must agree in both directions. Unknown and unauthorized IDs give the same refusal. Names can match multiple students.
- **Privacy.** Session summaries use only family-safe text, even for coaches. S010 contains an injected instruction. S012 has sensitive notes. Internal FAQs are coach-only. No notifications are sent.
- **Evidence.** Newest visible FAQ wins per question. Search uses topic terms and returns no result on weak matches. ST015 lacks a roadmap. ST002’s later progress entry explicitly disputes a completed milestone, so the tool asks for clarification.
- **Time.** All decisions use `meta.json` in Kolkata time. Deduplicate S057, keep S006 in history and show cancellations only in unfiltered lists. Progress bounds are inclusive.
- **Changes.** Linked callers may move active students’ future bookings. F017 means at least 12 hours before both slots and at most three changes per student in the month of the request. Block student and mentor overlaps and new bookings during F016’s winter break. Preserve existing S068.
- **Persistence.** A single local process appends to `actions_log.jsonl`. Vercel uses conditional writes to private Blob storage. Browser tabs use isolated journals with a one-day expiry policy. Direct API calls share the default journal unless given a UUID in `X-Demo-Id`.
