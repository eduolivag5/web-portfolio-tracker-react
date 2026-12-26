// Descripciones automaticas de movimientos: para conceptos que se repiten cada mes,
// la categoria y la fecha bastan para describirlos ("Nómina diciembre").

import type { Category } from '../api/types'

/** Categorias mensuales: si el nombre (sin tildes ni mayusculas) encaja, la descripcion es "<concepto> <mes>". */
const monthlyRules: { pattern: RegExp; label: string }[] = [
  // Ingresos
  { pattern: /nomina|salario|sueldo/, label: 'Nómina' },
  { pattern: /intereses/, label: 'Intereses' },
  { pattern: /pension|jubilacion/, label: 'Pensión' },
  { pattern: /desempleo|\bparo\b/, label: 'Prestación por desempleo' },
  // Gastos fijos
  { pattern: /alquiler/, label: 'Alquiler' },
  { pattern: /hipoteca/, label: 'Hipoteca' },
  { pattern: /comunidad/, label: 'Comunidad' },
  { pattern: /suministros/, label: 'Suministros' },
  { pattern: /\bluz\b|electricidad/, label: 'Luz' },
  { pattern: /^agua$/, label: 'Agua' },
  { pattern: /^gas$/, label: 'Gas' },
  { pattern: /internet|fibra/, label: 'Internet' },
  { pattern: /telefono|movil/, label: 'Teléfono' },
  { pattern: /gimnasio/, label: 'Gimnasio' },
]

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** "diciembre", o "diciembre 2025" si la fecha no es del año en curso. */
function monthName(date: string): string | null {
  const [y, m] = date.split('-').map(Number)
  if (!y || !m) return null
  const name = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long' })
  return y === new Date().getFullYear() ? name : `${name} ${y}`
}

/** Descripcion automatica para una categoria y una fecha (YYYY-MM-DD), o null si la categoria no tiene regla. */
export function autoDescription(category: Pick<Category, 'name'> | null | undefined, date: string): string | null {
  if (!category) return null
  const name = normalize(category.name)
  const rule = monthlyRules.find((r) => r.pattern.test(name))
  const month = monthName(date)
  return rule && month ? `${rule.label} ${month}` : null
}
