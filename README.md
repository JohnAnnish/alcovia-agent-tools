<h1 align="center">Alcovia Assistant Tools</h1>

<p align="center">
  Eight tools for a student guidance assistant, built with TypeScript, Express and Zod.
</p>

<p align="center">
  <a href="https://alcovia-agent-tools.vercel.app"><strong>Open live playground</strong></a> &nbsp; · &nbsp;
  <a href="docs/architecture.md">Architecture guide</a> &nbsp; · &nbsp;
  <a href="https://alcovia-agent-tools.vercel.app/tools">API schemas</a> &nbsp; · &nbsp;
  <a href="data/sample_calls.json">Sample calls</a>
</p>

**Can a parent move a mentoring session to Monday evening?** The API verifies the family relationship, checks both the student’s and mentor’s calendars, then records the change or explains why it declined.

[![Architecture of the Alcovia API. The client sends a request through validation and access checks to eight tools. They read original records and keep changes in a separate action log.](docs/architecture.svg)](docs/architecture.md)

## Try it live

In the [playground](https://alcovia-agent-tools.vercel.app), choose an example and click **Run request**. The **Response** panel shows the result.

| Tool | Example | What to look for |
| :--- | :--- | :--- |
| Reschedule session | Move a session | `S005` moves to 28 Dec. Select **View sessions** and run again to verify. |
| List sessions | Unrelated parent | `forbidden` protects another family’s schedule. |
| Get roadmap | Conflicting records | `needs_clarification` flags a disputed milestone. |

## Run locally

With **Node.js 22.14+** and npm, run this from a fresh clone to install dependencies and start [localhost:3000](http://localhost:3000).

```sh
npm run demo
```

- `npm run verify` checks types and runs 108 tests. [See CI results for Node 22 and 24.](https://github.com/JohnAnnish/alcovia-agent-tools/actions/workflows/check.yml)
- `npm run smoke` checks all eight sample calls and reset in an isolated live demo.

## Decisions behind the API

- **Privacy.** Parent and coach links must agree in both records. Session responses omit internal notes, including the injected instruction in `S010`.
- **Scheduling.** The [clock](data/meta.json) stays at 21 Dec 2026, 10 AM IST. I interpreted FAQ `F017` as requiring 12 hours’ notice for both slots. Each student gets three moves per month, counted by request date.
- **State.** Successful actions go into `actions_log.jsonl` locally or private Blob storage on Vercel. Reset clears the selected log. Original records stay intact.

The [assignment](https://github.com/gaurav-alcovia/sde-intern-take-home/blob/main/ASSIGNMENT.md) assumes a signed-in caller. The demo lets you simulate that identity. **Use synthetic data only.**
