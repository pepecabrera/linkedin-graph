import { random } from './layout.ts'

const FIRST = 'Lucía Mateo Carmen Iván Noa Hugo Elena Bruno Irene Pablo Marta Adrián Julia Diego Alba Leo Sara Nicolás Inés Óscar Vera Tomás Aitana Rubén Clara Joan Nerea Álex Olivia Samuel'.split(' ')
const LAST = 'García Soto Vidal Romero Ibáñez Ferrer Molina Castro Núñez Prieto Serra Lozano Vega Campos Rey Pascual Duarte Cano Bravo Moya Quintana Rubio Salas Otero Marín Peña'.split(' ')
// Empresas inventadas, de mayor a menor presencia en la red de ejemplo.
const COMPANIES = ['Faro Norte', 'Telar Digital', 'Banco Alameda', 'Órbita Labs', 'Clínica Olmo', 'Mercado Lince', 'Estudio Marea', 'Nube Parda', 'Energía Cierzo', 'Universidad del Tajo', 'Rutas Vilano', 'Cobre Consultores', 'Papel y Tinta', 'Andén 9', 'Granja Solana', 'Taller Bruma', 'Seguros Encina', 'Vértice Robótica', 'Pan de Luna', 'Mapas Ulises', 'Áncora Legal', 'Radio Tránsito', 'Café Poniente', 'Hilo Rojo', 'Motor Sirio', 'Isla Datos', 'Aulas Abiertas', 'Teatro Umbral', 'Viveros Lima', 'Puente Capital']
const POSITIONS = ['Software Engineer', 'Desarrolladora backend', 'Data Scientist', 'DevOps Engineer', 'Ingeniero de datos', 'Frontend Developer', 'CEO & Founder', 'Directora de operaciones', 'Project Manager', 'CTO', 'Sales Executive', 'Key Account Manager', 'Director comercial', 'Business Developer', 'Product Manager', 'UX Designer', 'Product Designer', 'Marketing Manager', 'Responsable de comunicación', 'SEO Specialist', 'Technical Recruiter', 'HR Business Partner', 'Financial Analyst', 'Abogada', 'Auditor', 'Profesora', 'Investigador', 'Fotógrafo', 'Traductora']
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

/** CSV ficticio con el mismo formato que exporta LinkedIn. */
export function sampleCsv(count: number): string {
  const rand = random(7)
  const pick = <T>(list: T[], skew = 1) => list[Math.floor(rand() ** skew * list.length)]
  const rows = Array.from({ length: count }, (_, i) => {
    const company = rand() < 0.78 ? pick(COMPANIES, 2.2) : rand() < 0.8 ? `${pick(LAST)} e hijos ${i}` : ''
    const year = 2012 + Math.floor(rand() ** 0.6 * 14)
    return [pick(FIRST), `${pick(LAST)} ${pick(LAST)}`, '', '', company, pick(POSITIONS, 1.3), `${1 + Math.floor(rand() * 28)} ${pick(MONTHS)} ${year}`].join(',')
  })
  return ['First Name,Last Name,URL,Email Address,Company,Position,Connected On', ...rows].join('\n')
}
