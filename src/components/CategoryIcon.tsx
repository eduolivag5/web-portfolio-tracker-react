import { createElement } from 'react'
import { categoryIcon } from '../lib/theme'

/** Icono de una categoria, deducido de su nombre. */
export default function CategoryIcon({ name, className, strokeWidth }: { name: string | null | undefined; className?: string; strokeWidth?: number }) {
  return createElement(categoryIcon(name), { className, strokeWidth })
}
