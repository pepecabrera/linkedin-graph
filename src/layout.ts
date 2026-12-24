import { fold, ROLES, type Contact } from './contacts.ts'

export type Mode = 'company' | 'role' | 'year'
export interface Point { x: number; y: number; z: number }
export interface Orbit { radius: number; tilt: number; spin: number }
/** Un átomo: el grupo es el núcleo y sus miembros, los electrones. */
export interface Group extends Point { key: string; label: string; members: Contact[]; orbits: Orbit[]; radius: number }
/** Un contacto en su órbita o, si no comparte grupo con nadie, un electrón libre. */
export type Place = { group: Group; orbit: Orbit; angle: number } | ({ group: null } & Point)
export interface Layout { groups: Group[]; places: Place[]; extent: number }

/** Generador mulberry32: la misma semilla da siempre el mismo grafo. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function groupOf(c: Contact, mode: Mode): [key: string, label: string] {
  if (mode === 'company') return [fold(c.company), c.company]
  if (mode === 'role') return [c.role, ROLES[c.role].label]
  const year = c.date === null ? '' : String(new Date(c.date).getFullYear())
  return [year, year]
}

const CORE = 34 // hueco libre alrededor de «Tú»
const TAU = Math.PI * 2
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

export function orbitPoint(group: Point, { radius, tilt, spin }: Orbit, angle: number): Point {
  const x = radius * Math.cos(angle)
  const flat = radius * Math.sin(angle)
  const z = flat * Math.cos(tilt)
  return {
    x: group.x + x * Math.cos(spin) - z * Math.sin(spin),
    y: group.y + flat * Math.sin(tilt),
    z: group.z + x * Math.sin(spin) + z * Math.cos(spin),
  }
}

/** Posición de un contacto tras girar `turn`; las órbitas interiores van más rápido. */
export function placeAt(place: Place, turn: number): Point {
  return place.group ? orbitPoint(place.group, place.orbit, place.angle + (turn * 14) / place.orbit.radius) : place
}

/** Llena las capas como un átomo real, 2n² electrones cada una, sin que se toquen entre sí. */
function fillOrbits(group: Group, phase: number): Place[] {
  const places: Place[] = []
  for (let n = 1; places.length < group.members.length; n++) {
    const radius = 9 + 8 * n
    const count = Math.min(2 * n * n, Math.floor((TAU * radius) / 7.5), group.members.length - places.length)
    const orbit = { radius, tilt: 0.5 * Math.sin(phase + n * GOLDEN), spin: phase + n * GOLDEN }
    group.orbits.push(orbit)
    group.radius = radius + 7
    for (let i = 0; i < count; i++) places.push({ group, orbit, angle: phase * n + (i / count) * TAU })
  }
  return places
}

/** Empaqueta los átomos de mayor a menor alrededor de «Tú»; los electrones libres quedan en un halo exterior. */
export function buildLayout(contacts: Contact[], mode: Mode): Layout {
  const byKey = new Map<string, Group>()
  for (const c of contacts) {
    const [key, label] = groupOf(c, mode)
    if (!key) continue
    const group = byKey.get(key)
    if (group) group.members.push(c)
    else byKey.set(key, { key, label, members: [c], orbits: [], radius: 0, x: 0, y: 0, z: 0 })
  }
  // Un átomo por cada contacto único llenaría la escena de ruido; por empresa hacen falta dos.
  const groups = [...byKey.values()].filter((g) => mode !== 'company' || g.members.length > 1)
  groups.sort((a, b) => b.members.length - a.members.length || (a.key < b.key ? -1 : 1))

  const rand = random(11)
  const placeOf = new Map<Contact, Place>()
  let theta = 0
  let packed = CORE
  groups.forEach((g, i) => {
    // Las conexiones más antiguas ocupan las capas interiores.
    g.members.sort((a, b) => (a.date ?? Infinity) - (b.date ?? Infinity) || a.id - b.id)
    const places = fillOrbits(g, rand() * TAU)
    g.members.forEach((c, j) => placeOf.set(c, places[j]))
    for (; ; theta += 5 / (CORE + theta * 3)) {
      const r = CORE + theta * 3
      g.x = r * Math.cos(theta)
      g.z = r * Math.sin(theta)
      if (r < g.radius + CORE) continue
      let free = true
      // Desde el último colocado: suele ser el que choca.
      for (let j = i - 1; j >= 0 && free; j--) free = Math.hypot(groups[j].x - g.x, groups[j].z - g.z) >= groups[j].radius + g.radius
      if (free) break
    }
    g.y = (rand() - 0.5) * 40
    packed = Math.max(packed, Math.hypot(g.x, g.z) + g.radius)
  })

  const loose = contacts.length - placeOf.size
  const inner = (packed + 14) ** 2
  const outer = inner + loose * 130
  const places = contacts.map((c): Place => {
    const place = placeOf.get(c)
    if (place) return place
    const r = Math.sqrt(inner + (outer - inner) * rand())
    const angle = rand() * TAU
    return { group: null, x: r * Math.cos(angle), y: (rand() - 0.5) * 40, z: r * Math.sin(angle) }
  })
  return { groups, places, extent: Math.sqrt(outer) }
}

export interface Area { left: number; top: number; right: number; bottom: number }

/** Encaja el grafo en la zona libre de un lienzo: cuánto alejar la cámara y cuántos píxeles desplazar la imagen. */
export function frame(width: number, height: number, free: Area) {
  const w = Math.max(free.right - free.left, 80)
  const h = Math.max(free.bottom - free.top, 80)
  return {
    zoom: Math.max((0.95 * height) / h, (1.1 * height) / w),
    x: width / 2 - (free.left + free.right) / 2,
    y: height / 2 - (free.top + free.bottom) / 2,
  }
}
