import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseContacts } from './contacts.ts'
import { buildLayout, placeAt } from './layout.ts'
import { sampleCsv } from './sample.ts'

const contacts = parseContacts(sampleCsv(600))

test('agrupa empresas sin distinguir mayúsculas y deja libres los contactos únicos o sin empresa', () => {
  const csv = 'First Name,Last Name,Company\nA,A,Faro\nB,B,FARO \nC,C,Solo\nD,D,\nE,E,\n'
  const { groups, places } = buildLayout(parseContacts(csv), 'company')
  assert.deepEqual(groups.map((g) => [g.label, g.members.length]), [['Faro', 2]])
  assert.deepEqual(places.map((p) => p.group?.label ?? null), ['Faro', 'Faro', null, null, null])
})

test('llena las capas 2, 8, 18… con las conexiones más antiguas dentro', () => {
  const rows = Array.from({ length: 14 }, (_, i) => `P${i},X,Faro,${14 - i} Jan 2020`)
  const list = parseContacts(['First Name,Last Name,Company,Connected On', ...rows].join('\n'))
  const { groups: [faro], places } = buildLayout(list, 'company')
  assert.deepEqual(faro.orbits.map((o) => places.filter((p) => p.group && p.orbit === o).length), [2, 8, 4])
  const oldest = places[13]
  assert.ok(oldest.group && oldest.orbit === faro.orbits[0])
})

for (const mode of ['company', 'role', 'year'] as const) {
  test(`coloca los átomos por ${mode} sin solaparse, con posiciones finitas y repetibles`, () => {
    const layout = buildLayout(contacts, mode)
    assert.deepEqual(buildLayout(contacts, mode), layout)
    assert.ok(layout.groups.length > 1)
    layout.groups.forEach((a, i) => {
      for (const b of layout.groups.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= a.radius + b.radius)
    })
    for (const place of layout.places) {
      const p = placeAt(place, 3.7)
      assert.ok([p.x, p.y, p.z].every(Number.isFinite))
      if (place.group) assert.ok(Math.hypot(p.x - place.group.x, p.y - place.group.y, p.z - place.group.z) < place.group.radius)
    }
  })
}

test('funciona con un solo contacto', () => {
  const { places, extent } = buildLayout(contacts.slice(0, 1), 'company')
  assert.equal(places.length, 1)
  assert.ok(Number.isFinite(extent) && extent > 0)
})
