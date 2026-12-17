const shapes = {
  people: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8.5 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M16 4a3.5 3.5 0 0 1 0 6m1.5 4a5 5 0 0 1 4.5 5v2',
  map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 11h18M8 15h1m4 0h1m-6 3h1',
  chart: 'M4 3v17h17M8 15v-4m5 4V6m5 9V9',
  search: 'M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 0 0 15 0M16 16l5 5',
  repeat: 'M4 9a7 7 0 0 1 7-5h9m-4-3 4 3-4 4m4 7a7 7 0 0 1-7 5H4m4 3-4-3 4-4',
  send: 'm21 3-7 18-4-7-7-4Zm0 0L10 14',
  message: 'M6 4h12q3 0 3 3v8q0 3-3 3h-8l-7 3V7q0-3 3-3M7 9h10M7 13h6',
  braces: 'M9 3H7q-2 0-2 3v3q0 3-3 3 3 0 3 3v3q0 3 2 3h2M15 3h2q2 0 2 3v3q0 3 3 3-3 0-3 3v3q0 3-2 3h-2',
  external: 'M6 18 18 6M6 6h12v12',
  play: 'M6 4v16l13-8Z',
  down: 'm6 9 6 6 6-6',
  right: 'M3 12h18m-7-7 7 7-7 7',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  copy: 'M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2M15 5V4q0-1-2-1H5q-2 0-2 2v9q0 2 2 2',
  align: 'M3 5h18M8 10h13M8 15h9M3 20h13',
  shield: 'M12 2 3.5 6v5q0 7 8.5 11 8.5-4 8.5-11V6Zm-4 10 3 3 5-6',
  clock: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0M12 6v6l4 2',
  reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  close: 'm5 5 14 14M5 19 19 5',
  github: 'M12 2A10 10 0 0 0 8.8 21.5v-3c-2.7.7-3.4-1.2-3.4-1.2-.5-1-1-1.2-1-1.2-.9-.7.1-.7.1-.7 1 .1 1.6 1 1.6 1 .9 1.5 2.2 1.1 2.8.8a2 2 0 0 1 .6-1.4C6 15.4 4.7 13.7 4.7 11a4 4 0 0 1 1-2.8 3.7 3.7 0 0 1 .2-2.7s1-.3 3.1 1.2a10.5 10.5 0 0 1 6 0c2.1-1.5 3.1-1.2 3.1-1.2a3.7 3.7 0 0 1 .2 2.7 4 4 0 0 1 1 2.8c0 2.7-1.3 4.4-4.8 4.8.6.6.7 1.3.7 2.1v3.6A10 10 0 0 0 12 2Z'
}

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('class','glyph')
  svg.setAttribute('aria-hidden','true')
  svg.dataset.icon = name
  const path = document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',shapes[name])
  if (name === 'github') {
    path.setAttribute('fill','currentColor')
    path.setAttribute('stroke','none')
  }
  svg.append(path)
  return svg
}

document.querySelectorAll('i[data-icon]').forEach(i => i.replaceWith(icon(i.dataset.icon)))
const wave = document.getElementById('wave')
for (let i = 0; i < 38; i++) {
  const line = document.createElementNS(wave.namespaceURI,'path')
  const t = i / 37
  const point = (x,y) => x + ' ' + y
  line.setAttribute('d', [
    'M',point(0,83+28*t),'C',point(113,98-35*t),point(108,4+182*t),point(238,80+30*t),
    'S',point(397,196-220*t),point(465,91-47*t),'S',point(557,43+142*t),point(650,85)
  ].join(' '))
  line.setAttribute('stroke', i % 3 ? '#7994ff' : '#425dec')
  line.setAttribute('stroke-opacity',.55 + .25*t)
  line.setAttribute('stroke-width','.86')
  wave.append(line)
}
