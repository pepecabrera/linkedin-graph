import '@fontsource-variable/inter'
import './style.css'
import { decodeCsv, fold, parseContacts, ROLES, type Contact, type RoleId } from './contacts.ts'
import { createGraph, type Target } from './graph.ts'
import type { Area, Mode } from './layout.ts'
import { sampleCsv } from './sample.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const query = $<HTMLInputElement>('query')
const until = $<HTMLInputElement>('until')
const file = $<HTMLInputElement>('file')
const card = $('card')
const number = new Intl.NumberFormat('es')
const people = (n: number) => `${number.format(n)} ${n === 1 ? 'contacto' : 'contactos'}`

let contacts: Contact[] = []
let haystack: string[] = []
let companies = new Map<string, Contact[]>()
let mode: Mode = 'company'
let firstMonth = 0
let playing = 0
const hiddenRoles = new Set<RoleId>()

// El tema del sistema manda hasta que se elige otro.
const systemDark = matchMedia('(prefers-color-scheme: dark)')
const isDark = () => (localStorage.getItem('theme') ?? (systemDark.matches ? 'dark' : 'light')) === 'dark'
document.documentElement.dataset.theme = localStorage.getItem('theme') ?? ''

const isLanding = () => document.body.classList.contains('landing')
const titleBox = () => $('intro').querySelector('h1')!.getBoundingClientRect()

/** Zona del lienzo que dejan libre el texto de la portada o los controles y la ficha. */
function freeArea(): Area {
  const { top, width, height } = $('graph').getBoundingClientRect()
  const area = { left: 0, top: 0, right: width, bottom: height }
  if (isLanding()) {
    const intro = $('intro').getBoundingClientRect()
    if (intro.width > width * 0.6) {
      area.top = $('tools').getBoundingClientRect().bottom - top
      area.bottom = titleBox().top - top - 12
    } else area.left = intro.right
    return area
  }
  const [bar, modes, timeline, roles, sheet] = [query, $('modes'), $('timeline'), $('roles'), card].map((e) => e.getBoundingClientRect())
  area.top = Math.max(bar.bottom, modes.bottom)
  if (timeline.height) area.bottom = timeline.top
  if (width > 1080 && $<HTMLDetailsElement>('roles').open) area.left = roles.right
  if (sheet.width > width * 0.6) area.bottom = sheet.top
  else if (sheet.width) area.right = sheet.left
  return area
}
const coveredAreas = () =>
  [...(isLanding() ? $('intro').children : [query, $('modes'), $('roles'), $('timeline'), card]), $('tools')]
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 0)

const graph = createGraph($('graph'), select, freeArea, coveredAreas)

function applyTheme() {
  document.documentElement.dataset.theme = localStorage.getItem('theme') ?? ''
  $('theme').ariaLabel = $('theme').title = isDark() ? 'Usar modo claro' : 'Usar modo oscuro'
  $('theme').classList.toggle('dark', isDark())
  graph.setTheme()
}
applyTheme()
systemDark.onchange = applyTheme

/** Crea un elemento; el texto entra siempre como texto, nunca como HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node: HTMLElementTagNameMap[K] = document.createElement(tag)
  Object.assign(node, props)
  node.append(...children)
  return node
}
const dot = (role: RoleId) => {
  const node = el('i', { className: 'dot' })
  node.style.background = `light-dark(${ROLES[role].light}, ${ROLES[role].dark})`
  return node
}

const monthOf = (date: number) => {
  const d = new Date(date)
  return d.getFullYear() * 12 + d.getMonth()
}
const atEnd = () => until.value === until.max
const isVisible = (c: Contact) =>
  !hiddenRoles.has(c.role) && (atEnd() || (c.date !== null && monthOf(c.date) - firstMonth <= +until.value))

function refresh() {
  graph.setVisible(isVisible)
  const month = firstMonth + +until.value
  const date = new Date(Math.floor(month / 12), month % 12).toLocaleDateString('es', { month: 'long', year: 'numeric' })
  $('moment').replaceChildren(el('strong', {}, people(contacts.filter(isVisible).length)), ` hasta ${date}`)
  until.setAttribute('aria-valuetext', date)
}

function load(list: Contact[]) {
  stop()
  contacts = list
  haystack = list.map((c) => fold(`${c.name} ${c.company} ${c.position}`))
  companies = Map.groupBy(list, (c) => fold(c.company))
  companies.delete('')
  hiddenRoles.clear()
  query.value = ''
  search()

  const months = list.flatMap((c) => (c.date === null ? [] : [monthOf(c.date)]))
  firstMonth = months.reduce((a, b) => Math.min(a, b), Infinity)
  const span = months.reduce((a, b) => Math.max(a, b), -Infinity) - firstMonth
  $('timeline').hidden = !(span > 0)
  until.max = String(Math.max(span, 0)) // antes que value: el navegador recorta value al máximo vigente
  until.value = until.max
  if (span > 0) drawHistogram(months, span)

  const counts = Map.groupBy(list, (c) => c.role)
  $('role-list').replaceChildren(
    ...(Object.keys(ROLES) as RoleId[]).filter((role) => counts.has(role)).map((role) => {
      const box = el('input', { type: 'checkbox', checked: true })
      box.onchange = () => {
        if (box.checked) hiddenRoles.delete(role)
        else hiddenRoles.add(role)
        refresh()
      }
      return el('label', {}, box, dot(role), el('span', {}, ROLES[role].label), el('b', {}, number.format(counts.get(role)!.length)))
    }),
  )
  select(null)
  graph.setContacts(list, mode)
  refresh()
}

function drawHistogram(months: number[], span: number) {
  const bins = new Array(Math.min(span + 1, 80)).fill(0)
  for (const m of months) bins[Math.floor(((m - firstMonth) / (span + 1)) * bins.length)]++
  const top = Math.max(...bins)
  const svg = $('histogram')
  svg.setAttribute('viewBox', `0 0 ${bins.length} 1`)
  svg.firstElementChild!.setAttribute('d', bins.map((n, i) => `M${i + 0.1} 1v${-n / top}h.8V1z`).join(''))
}

function setMode(next: Mode) {
  mode = next
  document.querySelector<HTMLInputElement>(`[name=mode][value=${next}]`)!.checked = true
  showCard(null)
  graph.setMode(next)
  refresh()
}

function select(target: Target | null) {
  if (target && 'contact' in target && !isVisible(target.contact)) resetFilters()
  showCard(target) // antes: su tamaño decide el encuadre
  graph.focus(target)
}

function resetFilters() {
  stop()
  hiddenRoles.clear()
  for (const box of $('role-list').querySelectorAll('input')) box.checked = true
  until.value = until.max
  refresh()
}

function selectCompany(key: string) {
  if (mode !== 'company') setMode('company')
  const group = graph.groupByKey(key)
  if (!group) return
  if (!group.members.some(isVisible)) resetFilters()
  select({ group })
}

const personButton = (c: Contact, detail: string) => {
  const button = el('button', { className: 'person' }, dot(c.role), el('span', {}, c.name, el('small', {}, detail)))
  button.onclick = () => select({ contact: c })
  return button
}

function showCard(target: Target | null) {
  card.hidden = !target
  document.body.classList.toggle('has-card', !!target)
  if (!target) return
  const close = el('button', { className: 'icon close', ariaLabel: 'Cerrar detalle' })
  close.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>'
  close.onclick = () => select(null)

  if ('group' in target) {
    const { label, members } = target.group
    card.replaceChildren(close, el('h2', {}, label), el('p', {}, people(members.length)),
      el('div', { className: 'people' }, ...members.map((c) => personButton(c, c.position || 'Sin cargo'))))
  } else {
    const c = target.contact
    const mates = (companies.get(fold(c.company)) ?? []).filter((other) => other !== c)
    card.replaceChildren(close, el('h2', {}, c.name), el('p', {}, c.position || 'Sin cargo indicado'))
    if (c.company) {
      if (mates.length) {
        const company = el('button', { className: 'link' }, c.company)
        company.onclick = () => selectCompany(fold(c.company))
        card.append(company)
      } else card.append(el('p', {}, c.company))
    }
    card.append(el('p', { className: 'role' }, dot(c.role), ROLES[c.role].label))
    if (c.date !== null) card.append(el('p', { className: 'muted' }, `Conectasteis el ${new Date(c.date).toLocaleDateString('es', { dateStyle: 'long' })}`))
    const links = el('div', { className: 'actions' })
    if (c.url) links.append(el('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, 'Ver perfil en LinkedIn'))
    if (c.email) links.append(el('a', { href: `mailto:${encodeURIComponent(c.email)}` }, 'Escribir correo'))
    if (links.childElementCount) card.append(links)
    if (mates.length) {
      card.append(el('h3', {}, `También en ${c.company}`),
        el('div', { className: 'people' }, ...mates.map((m) => personButton(m, m.position || 'Sin cargo'))))
    }
  }
  card.scrollTop = 0
}

function search() {
  const words = fold(query.value).split(/\s+/).filter(Boolean)
  const results = $('results')
  if (!words.length) return results.replaceChildren()
  const matches = (text: string) => words.every((w) => text.includes(w))
  const firms = [...companies].filter(([key, list]) => list.length > 1 && matches(key)).sort((a, b) => b[1].length - a[1].length).slice(0, 3)
  const found = contacts.filter((_, i) => matches(haystack[i]))
  const pick = (button: HTMLButtonElement, action: () => void) => {
    button.onclick = () => {
      query.value = ''
      search()
      action()
    }
    return button
  }
  results.replaceChildren(
    ...firms.map(([key, list]) => pick(el('button', { className: 'person' }, el('i', { className: 'dot hub' }), el('span', {}, list[0].company, el('small', {}, people(list.length)))), () => selectCompany(key))),
    ...found.slice(0, 8).map((c) => pick(personButton(c, [c.position, c.company].filter(Boolean).join(', ')), () => select({ contact: c }))),
    el('p', {}, found.length ? (found.length > 8 ? `${people(found.length)}. Escribe más para acotar.` : people(found.length)) : 'Ningún contacto coincide. Prueba con otra empresa o cargo.'),
  )
}

function setPlaying(on: boolean) {
  $('play').classList.toggle('playing', on)
  $('play').ariaLabel = $('play').title = on ? 'Pausar' : 'Ver crecer tu red'
}

function stop() {
  clearInterval(playing)
  playing = 0
  setPlaying(false)
}

function play() {
  if (playing) return stop()
  select(null)
  graph.overview()
  if (atEnd()) until.value = '0'
  refresh()
  setPlaying(true)
  playing = window.setInterval(() => {
    until.value = String(+until.value + 1)
    refresh()
    if (atEnd()) stop()
  }, Math.max(60, 14000 / (+until.max || 1)))
}

function enter() {
  document.body.classList.remove('landing')
  $('intro').hidden = true
  $('hud').hidden = false
  $('graph').removeAttribute('aria-hidden')
  scrollTo(0, 0)
  graph.overview()
}

let noticeTimer = 0
function notify(message: string) {
  $('notice').textContent = message
  $('notice').hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => ($('notice').hidden = true), 9000)
}

async function openFile(source: File | undefined) {
  if (!source) return
  try {
    const list = parseContacts(decodeCsv(await source.arrayBuffer()))
    $('notice').hidden = true
    load(list)
    enter()
  } catch (error) {
    notify(error instanceof Error ? error.message : 'No se ha podido leer el archivo.')
  }
}

$('open').onclick = $('reopen').onclick = () => file.click()
file.onchange = () => {
  openFile(file.files?.[0])
  file.value = ''
}
$('demo').onclick = enter
$('overview').onclick = () => {
  select(null)
  graph.overview()
}
$('play').onclick = play
$('theme').onclick = () => {
  localStorage.setItem('theme', isDark() ? 'light' : 'dark')
  applyTheme()
}
until.oninput = () => {
  stop()
  refresh()
}
query.oninput = search
$('modes').onchange = (e) => setMode((e.target as HTMLInputElement).value as Mode)
if (innerWidth < 700 || innerHeight < 500) $<HTMLDetailsElement>('roles').open = false

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (query.value) {
    query.value = ''
    search()
  } else select(null)
})
addEventListener('dragover', (e) => {
  e.preventDefault()
  document.body.classList.add('dropping')
})
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dropping')
})
addEventListener('drop', (e) => {
  e.preventDefault()
  document.body.classList.remove('dropping')
  openFile(e.dataTransfer?.files[0])
})

load(parseContacts(sampleCsv(620)))

// El texto cambia de alto al abrir la ayuda o al llegar la tipografía.
const resized = new ResizeObserver(() => graph.reframe())
for (const e of [...$('intro').children, $('roles')]) resized.observe(e)
