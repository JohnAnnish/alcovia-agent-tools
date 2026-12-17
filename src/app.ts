import express, { type ErrorRequestHandler, type Request } from 'express'
import { Refusal, invalid } from './domain.js'
import { prepare, catalog } from './tools.js'
import type { Store } from './store.js'

// API clients share the default exercise. The optional browser demo uses a
// separate journal per tab so resetting an example cannot disturb an evaluator.
function namespace(req: Request) {
  const space = req.get('X-Demo-Id')
  if (space === undefined) return ''
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(space)) invalid('Invalid demo ID.')
  return space
}

export function createApp(store: Store) {
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.set('X-Content-Type-Options', 'nosniff')
    next()
  })
  app.use(express.json({ limit: '16kb' }))
  app.get('/tools', (_req, res) => res.json(catalog))
  app.post('/tools/:name', async (req, res) => {
    const name = req.params.name
    const operation = prepare(name, req.body)
    const space = namespace(req)
    const usesLog = ['list_sessions', 'reschedule_session', 'escalate_to_coach', 'log_feedback'].includes(name)
    const data = usesLog ? await store.run(space, operation) : operation([]).data
    res.json({ ok: true, data })
  })
  app.post('/reset', async (req, res) => {
    await store.reset(namespace(req))
    res.json({ ok: true, data: {} })
  })
  app.use(express.static('public', { dotfiles: 'deny' }))
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Unknown route. See GET /tools.' } })
  })
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof Refusal) {
      res.json({ ok: false, error: { code: error.code, message: error.message } })
    } else if (error.status >= 400 && error.status < 500) {
      res.status(error.status).json({ ok: false, error: { code: 'invalid_request', message: 'Check the JSON body and its size.' } })
    } else {
      console.error('Tool storage or execution failure', error.name)
      res.status(503).json({ ok: false, error: { code: 'needs_clarification', message: 'Cannot verify state. Check before retrying.' } })
    }
  }
  app.use(handleError)
  return app
}
