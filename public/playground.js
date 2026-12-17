import { icon } from './art.js'
import { examples } from './examples.js'

const el = id => document.getElementById(id)
const stringify = object => JSON.stringify(object, null, 2)
const demo = sessionStorage.getItem('alcovia-demo') || crypto.randomUUID()
sessionStorage.setItem('alcovia-demo', demo)
const headers = { 'Content-Type': 'application/json', 'X-Demo-Id': demo }
const writes = new Set(['log_feedback', 'reschedule_session', 'escalate_to_coach'])
let selected = 'list_sessions'
let catalog = []
let lastResult = ''
let toastTimer
let revision = 0
let busy = false

function toast(text) {
  clearTimeout(toastTimer)
  el('toast').textContent = text
  el('toast').hidden = false
  toastTimer = setTimeout(() => { el('toast').hidden = true }, 2500)
}

// Render untrusted JSON strictly as text, including anything pasted into the editor.
function paint(target, source) {
  const fragment = document.createDocumentFragment()
  for (const line of source.split('\n')) {
    const row = document.createElement('span')
    row.className = 'line'
    let offset = 0
    for (const match of line.matchAll(/"(?:\\.|[^"\\])*"|true|false|null|-?\b\d+(?:\.\d+)?\b/g)) {
      row.append(line.slice(offset, match.index))
      const token = document.createElement('span')
      token.textContent = match[0]
      offset = match.index + match[0].length
      token.className = match[0][0] !== '"' ? 'num' : /^\s*:/.test(line.slice(offset)) ? 'key' : 'str'
      row.append(token)
    }
    row.append(line.slice(offset))
    fragment.append(row)
  }
  target.replaceChildren(fragment)
  target.scrollTop = target.scrollLeft = 0
}

function reflectScroll() {
  el('highlight').scrollTop = el('payload').scrollTop
  el('highlight').scrollLeft = el('payload').scrollLeft
}

function clearResponse(message) {
  el('outcome').textContent = ''
  delete el('outcome').dataset.kind
  el('timing').textContent = ''
  el('result').textContent = message
  el('result').scrollTop = el('result').scrollLeft = 0
  el('follow').hidden = true
  lastResult = ''
}

function edit() {
  revision++
  paint(el('highlight'), el('payload').value)
  reflectScroll()
  clearResponse('Select “Run request” to see the response here.')
}

function selectTool(name, index = 0, custom) {
  selected = name
  el('picker').value = name
  document.querySelectorAll('#menu button').forEach(button => {
    button.setAttribute('aria-current', String(button.dataset.tool === name))
  })
  el('path').textContent = '/tools/' + name
  const presets = examples[name][2]
  el('example').replaceChildren(...presets.map(({label}, i) => new Option(label, i)))
  el('example').selectedIndex = index
  el('payload').value = stringify(custom || presets[index].request)
  el('payload').scrollLeft = el('payload').scrollTop = 0
  el('hint').textContent = presets[index].hint
  edit()
}

function lock(state) {
  busy = state
  for (const id of ['run','reset','format','example','picker','follow']) el(id).disabled = state
  document.querySelectorAll('#menu button').forEach(button => { button.disabled = state })
  el('payload').readOnly = state
}

async function run() {
  if (busy) return
  if (matchMedia('(max-width: 710px)').matches) {
    el('result').closest('.response').scrollIntoView({ block: 'nearest' })
  }
  const body = el('payload').value
  try { JSON.parse(body) }
  catch { clearResponse('Invalid JSON. Check the quotes and commas.'); return }
  lock(true)
  const version = revision
  clearResponse('Running request…')
  const start = performance.now()
  try {
    const response = await fetch('/tools/' + selected, { method:'POST', headers, body })
    const result = await response.json()
    if (version !== revision) return
    lastResult = stringify(result)
    paint(el('result'), lastResult)
    el('outcome').textContent = result.ok ? 'Success' : 'Refused'
    el('outcome').dataset.kind = result.ok ? 'pass' : 'stop'
    el('timing').textContent = Math.round(performance.now() - start) + ' ms'
    el('follow').hidden = !(result.ok && selected === 'reschedule_session')

  } catch {
    clearResponse('Could not read the API response. Check connectivity and verify the current state before retrying.')
  } finally { lock(false) }
}

for (const [name, [label, glyph]] of Object.entries(examples)) {
  if (name === 'list_students' || name === 'reschedule_session') {
    const heading = document.createElement('h2')
    heading.textContent = writes.has(name) ? 'Actions' : 'Read tools'
    el('menu').append(heading)
  }
  const button = document.createElement('button')
  button.append(icon(glyph),label)
  button.dataset.tool = name
  button.onclick = () => selectTool(name)
  el('menu').append(button)
  el('picker').add(new Option(label,name))
}

el('picker').onchange = e => selectTool(e.target.value)
el('example').onchange = e => selectTool(selected,e.target.selectedIndex)
el('payload').oninput = edit
el('payload').onscroll = reflectScroll
el('format').onclick = () => {
  try {
    el('payload').value = stringify(JSON.parse(el('payload').value))
    paint(el('highlight'),el('payload').value)
    reflectScroll()
  } catch { toast('Fix the JSON before formatting.') }
}
el('run').onclick = run
el('follow').onclick = () => {
  const student_id = JSON.parse(lastResult).data.session.student_id
  const {role,caller_id} = JSON.parse(el('payload').value)
  selectTool('list_sessions',3,{ caller_id,role,args:{ student_id,status:'upcoming' } })
  el('hint').textContent = 'Select Run request to check the updated session time.'
  el('run').focus()
}
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !el('detail').open) run()
})
el('docs').onclick = () => {
  const tool = catalog.find(t => t.name === selected)
  if (!tool) return toast('The tool catalog is unavailable. Refresh this page to retry.')
  el('dialog-title').textContent = examples[selected][0]
  el('description').textContent = tool.description
  el('schema').textContent = stringify(tool.parameters)
  el('detail').showModal()
}
el('close').onclick = () => el('detail').close()
el('reset').onclick = async () => {
  lock(true)
  try {
    const response = await fetch('/reset',{ method:'POST', headers, body:'{}' })
    if (!(await response.json()).ok) throw new Error()
    lock(false)
    selectTool(selected,el('example').selectedIndex)
    toast('Demo restored to the original records.')
  } catch { lock(false); toast('Reset failed. Please try again.') }
}
async function copy(text) {
  if (!text) return toast('Run a request first.')
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard.') }
  catch { toast('Select the text and copy it manually.') }
}
el('copy-in').onclick = () => copy(el('payload').value)
el('copy-out').onclick = () => copy(lastResult)

selectTool(selected)
lock(false)
fetch('/tools').then(r => r.json()).then(tools => {
  if (tools.length !== 8) throw new Error()
  catalog = tools
  el('status').textContent = 'API online'
  el('status').parentElement.classList.add('online')
}).catch(() => { el('status').textContent = 'API unreachable' })
