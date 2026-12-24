import Papa from 'papaparse'

// Orden fijo: la separación entre colores vecinos está validada para daltonismo en claro (#fff) y oscuro (#1b1b1d).
export const ROLES = {
  tech: { label: 'Ingeniería y datos', light: '#257de0', dark: '#338ced' },
  sales: { label: 'Ventas y negocio', light: '#f47230', dark: '#e76624' },
  product: { label: 'Producto y diseño', light: '#00b894', dark: '#00a888' },
  lead: { label: 'Dirección y gestión', light: '#f2a600', dark: '#d28e05' },
  marketing: { label: 'Marketing y comunicación', light: '#ee7fac', dark: '#e24d8b' },
  people: { label: 'Personas y talento', light: '#008a17', dark: '#0aac23' },
  finance: { label: 'Finanzas y legal', light: '#6a4ce2', dark: '#9887ef' },
  edu: { label: 'Educación, ciencia y salud', light: '#ec4647', dark: '#eb6263' },
  other: { label: 'Otros', light: '#8c8c94', dark: '#8c8c94' },
} as const
export type RoleId = keyof typeof ROLES

export interface Contact {
  id: number
  name: string
  company: string
  position: string
  email: string
  url: string
  date: number | null
  role: RoleId
}

/** Minúsculas y sin acentos, para comparar textos. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// Gana la primera regla que coincide, por eso los cargos genéricos de gestión van al final.
const ROLE_RULES: [RoleId, RegExp][] = [
  ['people', /recruit|talent|human resources|recursos humanos|\b(hr|rrhh|people)\b|seleccion/],
  ['lead', /\b(ceo|cto|coo|cfo|cio|cmo|chief|founder|cofounder|fundador\w*|owner|propietari\w*|president\w*|vicepresident\w*|gerente)\b|director\w* general|managing director/],
  ['edu', /profes|teacher|lecturer|docente|maestr|student|estudiante|phd|researcher|investigador|scientific|becari|medic|doctor|enfermer|nurse|psicolog/],
  ['sales', /\bsales\b|ventas|comercial|account (manager|executive)|business develop|desarrollo de negocio|customer success|partnership/],
  ['marketing', /marketing|comunicacion|communicat|content|contenido|\bseo\b|social media|community|brand|marca|periodis|journalis|copywrit/],
  ['product', /product (manager|owner|design|lead)|\bproduct[o]?\b|design|disen|\b(ux|ui)\b|creativ/],
  ['finance', /financ|account(ant|ing)|contab|auditor|legal|abogad|lawyer|attorney|counsel|\btax\b|fiscal|invest(or|ment)|banca|economist/],
  ['tech', /engineer|ingenier|develop|desarrollador|programador|software|\bdata\b|datos|devops|backend|frontend|full.?stack|architect|arquitect|\bit\b|sysadmin|sistemas|security|ciberseg|machine learning|\bai\b|\bqa\b|tech/],
  ['lead', /director|head of|manager|\bvp\b|partner|\bsocio|\bsocia\b|\blead\b|responsable|jef[ea]|coordinador/],
]

export function classifyRole(position: string): RoleId {
  const p = fold(position)
  return ROLE_RULES.find(([, re]) => re.test(p))?.[0] ?? 'other'
}

const MONTHS = ['jan|ene', 'feb', 'mar', 'apr|abr', 'may', 'jun', 'jul', 'aug|ago', 'sep', 'oct', 'nov', 'dec|dic'].map((m) => new RegExp(`^(${m})`))

function parseDate(s: string): number | null {
  const m = fold(s).match(/^(\d{1,2})[\s-]+([a-z]+)\.?[\s-]+(\d{4}|\d{2})$/)
  const month = m ? MONTHS.findIndex((re) => re.test(m[2])) : -1
  if (!m || month < 0) return null
  return new Date(+m[3] + (m[3].length === 2 ? 2000 : 0), month, +m[1]).getTime()
}

/** Excel suele guardar los CSV en windows-1252; LinkedIn exporta en UTF-8. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function parseContacts(csv: string): Contact[] {
  // LinkedIn antepone unas líneas de notas a la cabecera.
  const header = csv.match(/^\uFEFF?"?First Name"?([,;\t])"?Last Name/im)
  if (!header) {
    throw new Error('Este archivo no tiene las columnas «First Name» y «Last Name». Elige el archivo Connections.csv de tu exportación de LinkedIn.')
  }
  const { data } = Papa.parse<Record<string, string>>(csv.slice(header.index), {
    header: true,
    skipEmptyLines: 'greedy',
    delimiter: header[1],
    transformHeader: (h) => fold(h.replace('\uFEFF', '')),
  })
  const contacts: Contact[] = []
  for (const row of data) {
    const get = (column: string) => (row[column] ?? '').trim()
    const name = `${get('first name')} ${get('last name')}`.trim()
    if (!name) continue
    const url = get('url')
    contacts.push({
      id: contacts.length,
      name,
      company: get('company'),
      position: get('position'),
      email: get('email address'),
      url: /^https?:\/\//i.test(url) ? url : '',
      date: parseDate(get('connected on')),
      role: classifyRole(get('position')),
    })
  }
  if (!contacts.length) throw new Error('El archivo tiene el formato correcto, pero no contiene ningún contacto.')
  return contacts
}
