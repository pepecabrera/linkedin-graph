import ForceGraph3D from '3d-force-graph'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, LineBasicMaterial, LineSegments, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
  type PerspectiveCamera,
} from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { fold, ROLES, type Contact, type RoleId } from './contacts.ts'
import { buildLayout, frame, orbitPoint, placeAt, random, type Area, type Group, type Mode, type Orbit, type Place } from './layout.ts'

const HIDDEN_LAYER = 1 // ni la cámara ni el puntero ven esta capa
const DISC = 0.6 // el resto del sprite es margen transparente: amplía la zona sensible al puntero
const DIMMED = 0.1

export type Target = { contact: Contact } | { group: Group }

interface Node {
  id: string
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  sprite: Sprite
  tone: RoleId | 'me' | 'nucleus'
  size: number
  shown: boolean
  lit: boolean
  pull: number
  contact?: Contact
  place?: Place
  group?: Group
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)

/** `free` es la zona sin controles donde se encuadra el grafo; `covered`, lo que tapa los rótulos. */
export function createGraph(element: HTMLElement, onPick: (target: Target | null) => void, free: () => Area, covered: () => Area[]) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const labelLayer = new CSS2DRenderer()
  labelLayer.domElement.className = 'labels'

  let contacts: Node[] = []
  let nuclei: Node[] = []
  let nucleusOf = new Map<Group, Node>()
  let extent = 300
  let focused: Target | null = null
  let hovered: Target | null = null
  let inside = false
  let turn = 0
  let ticks = 0
  let fade = 1 // opacidad de lo que no está resaltado
  let dark = false
  let paper = new Color('#fff')
  let ink = new Color('#000')

  // Discos planos, uno por color; los atenuados comparten opacidad para animarla de una vez.
  const discs = new Map<string, SpriteMaterial>()
  function disc(tone: Node['tone'], lit: boolean): SpriteMaterial {
    const key = `${tone}${lit}`
    let material = discs.get(key)
    if (!material) {
      const color = tone === 'me' ? ink : tone === 'nucleus' ? mix(0.55) : new Color(ROLES[tone][dark ? 'dark' : 'light'])
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 128
      const ctx = canvas.getContext('2d')!
      ctx.beginPath()
      ctx.arc(64, 64, 64 * DISC, 0, Math.PI * 2)
      ctx.fillStyle = color.getStyle()
      ctx.fill()
      ctx.lineWidth = 6 // filo del color del fondo, separa los discos que se pisan
      ctx.strokeStyle = paper.getStyle()
      ctx.stroke()
      const map = new CanvasTexture(canvas)
      map.colorSpace = SRGBColorSpace
      material = new SpriteMaterial({ map, depthWrite: false, opacity: lit ? 1 : fade })
      discs.set(key, material)
    }
    return material
  }
  // Mezcla en sRGB: en el espacio lineal de Three los grises claros casi no se verían en modo claro.
  const mix = (strength: number) =>
    paper.clone().convertLinearToSRGB().lerp(ink.clone().convertLinearToSRGB(), strength).convertSRGBToLinear()

  const node = (id: string, tone: Node['tone'], size: number, extra: Partial<Node> = {}): Node => {
    const sprite = new Sprite(disc(tone, true))
    sprite.scale.setScalar(size / DISC)
    return { id, tone, size, sprite, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, shown: true, lit: true, pull: 0.09, ...extra }
  }
  const resize = (n: Node, size: number) => {
    n.size = size
    n.sprite.scale.setScalar(size / DISC)
  }
  const targetOf = (n: Node): Target | null => (n.contact ? { contact: n.contact } : n.group ? { group: n.group } : null)
  const nodeOf = (t: Target) => ('contact' in t ? contacts[t.contact.id] : nucleusOf.get(t.group))

  const me = node('me', 'me', 17)

  const graph = new ForceGraph3D(element, { controlType: 'orbit', extraRenderers: [labelLayer as never] })
    .showNavInfo(false)
    .enableNodeDrag(false)
    .cooldownTime(Infinity)
    .nodeThreeObject((n) => (n as Node).sprite)
    .nodeLabel((n) => {
      const { contact, group } = n as Node
      if (!inside) return ''
      if (contact) return `<b>${escapeHtml(contact.name)}</b><br>${escapeHtml(contact.position || 'Sin cargo')}`
      return group ? `<b>${escapeHtml(group.label)}</b><br>${group.members.length} contactos` : ''
    })
    .onNodeClick((n) => onPick(targetOf(n as Node)))
    .onNodeHover((n) => {
      hovered = n && inside ? targetOf(n as Node) : null
      if (!focused) highlight()
    })
    .onBackgroundClick(() => onPick(null))
    .d3Force('link', null).d3Force('charge', null).d3Force('center', null)

  // La librería sigue evaluando la última posición del puntero aunque ya esté sobre los controles.
  element.addEventListener('pointerenter', () => (inside = true))
  element.addEventListener('pointerleave', () => {
    inside = false
    hovered = null
    if (!focused) highlight()
  })

  const controls = graph.controls() as unknown as OrbitControls
  controls.enableDamping = true
  controls.maxDistance = 9000
  graph.renderer().setPixelRatio(Math.min(devicePixelRatio, 2))
  // El lienzo ocupa toda la pantalla; el grafo se lleva a la zona libre desplazando la proyección.
  let moved = false // si la vista la ha elegido quien mira, un cambio de tamaño no la toca
  let touching = false
  controls.addEventListener('start', () => (touching = true))
  controls.addEventListener('change', () => (moved ||= touching))
  controls.addEventListener('end', () => (touching = false))
  const shift = { x: 0, y: 0 }
  const framing = () => frame(element.clientWidth, element.clientHeight, free())
  function slide(ease: number) {
    const { x, y } = framing()
    shift.x += (x - shift.x) * ease
    shift.y += (y - shift.y) * ease
    const { clientWidth: w, clientHeight: h } = element
    ;(graph.camera() as PerspectiveCamera).setViewOffset(w, h, shift.x, shift.y, w, h)
  }
  function reframe(ms = 500) {
    if (moved) return
    if (focused) lookAt(focused, ms)
    else overview(ms)
  }
  new ResizeObserver(() => {
    graph.width(element.clientWidth).height(element.clientHeight)
    slide(1)
    reframe(0)
  }).observe(element)

  // Enlaces y órbitas van cada uno en una sola geometría: dos draw calls aunque haya miles.
  const newLines = () => {
    const lines = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
    lines.frustumCulled = false
    lines.renderOrder = -1
    graph.scene().add(lines)
    return lines
  }
  const bonds = newLines()
  const orbits = newLines()

  // La simulación aplica v *= 0.6 antes de mover, de ahí la división.
  graph.d3Force('orbit', (() => {
    if (!still && !focused && !hovered) turn += 0.005
    for (const list of [nuclei, contacts]) {
      for (const n of list) {
        const to = n.group ?? placeAt(n.place!, turn)
        if (still) {
          n.x = to.x; n.y = to.y; n.z = to.z
          continue
        }
        n.vx = ((to.x - n.x) * n.pull) / 0.6
        n.vy = ((to.y - n.y) * n.pull) / 0.6
        n.vz = ((to.z - n.z) * n.pull) / 0.6
      }
    }
  }) as never)
  graph.onEngineTick(() => {
    const goal = active() ? DIMMED : 1
    fade = still ? goal : fade + (goal - fade) * 0.14
    for (const [key, material] of discs) if (key.endsWith('false')) material.opacity = fade
    orbits.material.opacity = still ? 1 : orbits.material.opacity + (1 - orbits.material.opacity) * 0.04
    slide(still ? 1 : 0.14)
    drawBonds()
    if (ticks++ % 12 === 0) placeLabels()
  })

  const active = () => focused ?? hovered // lo elegido manda sobre lo que pase bajo el puntero

  /** Reescribe los enlaces: siempre «Tú» con cada núcleo y, al resaltar, el núcleo con sus electrones. */
  function drawBonds() {
    const position = bonds.geometry.getAttribute('position') as BufferAttribute | undefined
    if (!position) return
    const color = bonds.geometry.getAttribute('color') as BufferAttribute
    const on = !!active()
    const plain = mix(0.22)
    const strong = mix(0.55)
    const faint = mix(0.05)
    let i = 0
    const segment = (a: Node, b: Node, c: Color) => {
      for (const n of [a, b]) {
        position.setXYZ(i, n.x, n.y, n.z)
        color.setXYZ(i++, c.r, c.g, c.b)
      }
    }
    for (const n of nuclei) if (n.shown) segment(me, n, !on ? plain : n.lit ? strong : faint)
    if (on) {
      for (const n of contacts) {
        const nucleus = n.lit && n.shown && n.place!.group && nucleusOf.get(n.place!.group)
        if (nucleus && nucleus.lit) segment(nucleus, n, strong)
      }
    }
    bonds.geometry.setDrawRange(0, i)
    position.needsUpdate = color.needsUpdate = true
  }

  /** Solo se dibujan las capas con algún electrón visible. */
  function drawOrbits() {
    const visible = new Map<Orbit, Group>()
    for (const { shown, place } of contacts) if (shown && place!.group) visible.set(place!.orbit, place!.group)
    const on = !!active()
    const positions: number[] = []
    const colors: number[] = []
    for (const [orbit, group] of visible) {
      const c = mix(!on ? 0.2 : nucleusOf.get(group)!.lit ? 0.32 : 0.05)
      const sides = 24 + Math.round(orbit.radius / 2)
      let from = orbitPoint(group, orbit, 0)
      for (let i = 1; i <= sides; i++) {
        const to = orbitPoint(group, orbit, (i / sides) * Math.PI * 2)
        positions.push(from.x, from.y, from.z, to.x, to.y, to.z)
        colors.push(c.r, c.g, c.b, c.r, c.g, c.b)
        from = to
      }
    }
    orbits.geometry.dispose()
    orbits.geometry = new BufferGeometry()
      .setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
      .setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  }

  function isLit(n: Node, to: Target): boolean {
    if (n === me) return true
    if ('group' in to) return (n.group ?? n.place!.group) === to.group
    const { group } = contacts[to.contact.id].place!
    if (n.group) return n.group === group
    return n.contact === to.contact || (!!to.contact.company && fold(n.contact!.company) === fold(to.contact.company))
  }

  /** Como en Obsidian: resalta el nodo y sus vecinos, y apaga el resto. */
  function highlight() {
    const to = active()
    // Sin nada activo se conserva el reparto anterior mientras `fade` devuelve lo atenuado a su sitio.
    if (to) for (const list of [[me], nuclei, contacts]) for (const n of list) n.lit = isLit(n, to)
    for (const list of [[me], nuclei, contacts]) for (const n of list) n.sprite.material = disc(n.tone, n.lit)
    drawOrbits()
    placeLabels()
  }

  // Los rótulos se reparten por prioridad y solo si caben: al acercarse van apareciendo más.
  const labels = new Map<Node, CSS2DObject>()
  function placeLabels() {
    const camera = graph.camera()
    const { clientWidth: width, clientHeight: height } = element
    const to = active()
    const picked = focused && nodeOf(focused)
    const point = new Vector3()
    const near = contacts
      .filter((n) => n.shown && (!to || n.lit))
      .map((n) => ({ n, d: camera.position.distanceTo(point.set(n.x, n.y, n.z)) * (labels.has(n) ? 0.85 : 1) }))
      .filter(({ d }) => d < 150)
      .sort((a, b) => a.d - b.d)
      .slice(0, 40)
    const wanted = [...(picked ? [picked] : []), me, ...nuclei.filter((n) => n.shown && (!to || n.lit)), ...near.map(({ n }) => n)]

    const scale = height / 2 / Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360)
    const gaps = new Map<Node, number>() // del centro del disco al rótulo, en píxeles
    const origin = element.getBoundingClientRect()
    const ui = +getComputedStyle(element).getPropertyValue('--ui')
    const boxes = covered().map((r): [left: number, top: number, right: number, bottom: number] =>
      [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top])
    const chosen = new Set<Node>()
    const radius = (extent * scale) / camera.position.length() // del grafo entero, en píxeles
    const limit = Math.min(width < 700 ? 16 : 44, Math.max(5, Math.round((radius / ui) ** 2 / 1200)))
    for (const n of wanted) {
      if (chosen.size >= limit) break
      if (chosen.has(n)) continue
      const gap = ((n.size / 2) * scale) / camera.position.distanceTo(point.set(n.x, n.y, n.z)) + 3
      point.project(camera)
      if (point.z > 1 || Math.abs(point.x) > 1.05 || Math.abs(point.y) > 1.05) continue
      const x = ((point.x + 1) / 2) * width
      const y = ((1 - point.y) / 2) * height
      const half = (textOf(n).length * (n.contact ? 3.4 : 4) + 6) * ui
      const box: (typeof boxes)[number] = [x - half, y + gap - 2, x + half, y + gap + 18 * ui]
      if (n !== picked && (box[0] < 0 || box[2] > width)) continue
      if (boxes.some((b) => box[0] < b[2] && b[0] < box[2] && box[1] < b[3] && b[1] < box[3])) continue
      boxes.push(box)
      gaps.set(n, gap)
      chosen.add(n)
    }
    for (const [n, label] of labels) {
      if (chosen.has(n) && label.element.classList.contains('picked') === (n === picked)) continue
      n.sprite.remove(label)
      labels.delete(n)
    }
    for (const n of chosen) {
      if (labels.has(n)) continue
      const el = document.createElement('span')
      el.className = `label ${n.contact ? 'electron' : 'nucleus'}${n === picked ? ' picked' : ''}`
      el.textContent = textOf(n)
      const label = new CSS2DObject(el)
      label.center.set(0.5, 0)
      n.sprite.add(label)
      labels.set(n, label)
    }
    for (const [n, label] of labels) label.element.style.paddingTop = `${gaps.get(n)}px`
  }
  const textOf = (n: Node) => n.contact?.name ?? n.group?.label ?? 'Tú'

  function setTheme() {
    const style = getComputedStyle(document.body)
    paper = new Color(style.backgroundColor)
    ink = new Color(style.color)
    dark = paper.r < 0.5
    for (const material of discs.values()) {
      material.map!.dispose()
      material.dispose()
    }
    discs.clear()
    graph.backgroundColor(style.backgroundColor)
    highlight()
  }

  function overview(ms = 1400) {
    moved = false
    const { zoom } = framing()
    const d = extent * zoom
    const z = (extent * 0.22) / zoom // de cerca, la perspectiva agranda la mitad inferior: se compensa subiéndola
    graph.cameraPosition({ x: 0, y: d * 1.95, z: z + d * 1.26 }, { x: 0, y: 0, z }, still ? 0 : ms)
  }

  function lookAt(target: Target, ms = 1200) {
    moved = false
    const n = nodeOf(target)!
    const { x, y, z } = n.group ?? placeAt(n.place!, turn)
    const distance = ('group' in target ? target.group.radius * 2.4 + 50 : 125) * framing().zoom
    const away = Math.atan2(z, x) + 0.6 // en diagonal, para que «Tú» no quede justo detrás
    graph.cameraPosition(
      { x: x + Math.cos(away) * distance * 0.8, y: y + distance * 0.9, z: z + Math.sin(away) * distance * 0.8 },
      { x, y, z },
      still ? 0 : ms,
    )
  }

  function setMode(mode: Mode) {
    for (const [n, label] of labels) n.sprite.remove(label)
    labels.clear()
    const layout = buildLayout(contacts.map((n) => n.contact!), mode)
    extent = layout.extent
    contacts.forEach((n, i) => (n.place = layout.places[i]))
    nuclei = layout.groups.map((group) => node(`group:${group.key}`, mode === 'role' ? (group.key as RoleId) : 'nucleus', 1, { group }))
    nucleusOf = new Map(nuclei.map((n) => [n.group!, n]))
    focused = hovered = null
    for (const n of contacts) n.lit = true
    const size = (nuclei.length + contacts.length) * 6
    bonds.geometry.dispose()
    bonds.geometry = new BufferGeometry()
      .setAttribute('position', new BufferAttribute(new Float32Array(size), 3))
      .setAttribute('color', new BufferAttribute(new Float32Array(size), 3))
    orbits.material.opacity = 0 // las órbitas aparecen cuando los electrones llegan
    graph.graphData({ nodes: [me, ...nuclei, ...contacts], links: [] })
    highlight()
    overview()
  }

  setTheme()

  return {
    setTheme,
    setMode,
    overview,
    reframe,
    setContacts(list: Contact[], mode: Mode) {
      const rand = random(5)
      contacts = list.map((contact) => node(`contact:${contact.id}`, contact.role, 5.5, { contact, pull: 0.025 + rand() * 0.05 }))
      setMode(mode)
    },
    setVisible(isVisible: (c: Contact) => boolean) {
      const counts = new Map<Group, number>()
      const show = (n: Node, shown: boolean) => {
        n.shown = shown
        n.sprite.traverse((o) => o.layers.set(shown ? 0 : HIDDEN_LAYER))
      }
      for (const n of contacts) {
        const shown = isVisible(n.contact!)
        // Al aparecer, cada contacto sale de «Tú» y vuela hasta su órbita.
        if (shown && !n.shown) n.x = n.y = n.z = 0
        show(n, shown)
        const { group } = n.place!
        if (shown && group) counts.set(group, (counts.get(group) ?? 0) + 1)
      }
      for (const n of nuclei) {
        const count = counts.get(n.group!) ?? 0
        resize(n, Math.min(20, 7 + 0.9 * Math.sqrt(count)))
        show(n, count > 0)
      }
      drawOrbits()
    },
    focus(next: Target | null) {
      const before = focused && nodeOf(focused)
      if (before?.contact) resize(before, 5.5)
      focused = next
      hovered = null
      highlight()
      const n = next && nodeOf(next)
      if (!n) {
        if (before) moved = true // al cerrar la ficha se conserva la vista
        return
      }
      if (n.contact) resize(n, 8)
      lookAt(next)
    },
    groupByKey: (key: string) => nuclei.find((n) => n.group!.key === key)?.group,
  }
}
