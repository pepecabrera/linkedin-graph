import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classifyRole, decodeCsv, parseContacts } from './contacts.ts'

const LINKEDIN = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing, because of privacy settings."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Lucía,Pérez,https://www.linkedin.com/in/lucia,lucia@example.com,"Faro, S.L.","Senior Software Engineer, Platform",24 Dec 2024
Iván,Soto,https://www.linkedin.com/in/ivan,,,,
,,,,,,
Eva,Mal,javascript:alert(1),,Faro,CEO,03 Jan 2020
`

test('lee el formato de LinkedIn con notas previas, comas y campos vacíos', () => {
  const [lucia, ivan, eva, ...rest] = parseContacts(LINKEDIN)
  assert.equal(rest.length, 0)
  assert.equal(lucia.name, 'Lucía Pérez')
  assert.equal(lucia.company, 'Faro, S.L.')
  assert.equal(lucia.role, 'tech')
  assert.equal(new Date(lucia.date!).getFullYear(), 2024)
  assert.equal(new Date(lucia.date!).getMonth(), 11)
  assert.deepEqual([ivan.company, ivan.position, ivan.email, ivan.date, ivan.role], ['', '', '', null, 'other'])
  assert.equal(eva.url, '', 'solo se aceptan enlaces http(s)')
})

test('lee un CSV guardado de nuevo con Excel en español', () => {
  const [c] = parseContacts('\uFEFFFirst Name;Last Name;URL;Email Address;Company;Position;Connected On\r\nAna;Gil;;;Faro;Comercial;24-dic-24\r\n')
  assert.equal(c.name, 'Ana Gil')
  assert.equal(c.role, 'sales')
  assert.equal(new Date(c.date!).getFullYear(), 2024)
})

test('recupera acentos de un archivo que no está en UTF-8', () => {
  assert.equal(decodeCsv(new Uint8Array([0x4c, 0x75, 0x63, 0xed, 0x61]).buffer), 'Lucía')
  assert.equal(decodeCsv(new TextEncoder().encode('Lucía').buffer), 'Lucía')
})

test('rechaza archivos que no son de contactos', () => {
  assert.throws(() => parseContacts('a,b\n1,2'), /First Name/)
  assert.throws(() => parseContacts('First Name,Last Name\n'), /ningún contacto/)
})

test('clasifica cargos en español e inglés', () => {
  const cases = {
    'CTO & Co-Founder': 'lead', 'Directora general': 'lead', 'Engineering Manager': 'tech', 'Data Scientist': 'tech',
    'Desarrollador backend': 'tech', 'Business Developer': 'sales', 'Director comercial': 'sales', 'Key Account Manager': 'sales',
    'Product Designer': 'product', 'Head of Marketing': 'marketing', 'Technical Recruiter': 'people', 'HR Business Partner': 'people',
    'Abogada': 'finance', 'Profesor de Ingeniería': 'edu', 'PhD Student': 'edu', 'Project Manager': 'lead', 'Astronauta': 'other', '': 'other',
  }
  for (const [position, role] of Object.entries(cases)) assert.equal(classifyRole(position), role, position)
})
