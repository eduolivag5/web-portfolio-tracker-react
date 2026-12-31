import { useState, type ReactNode } from 'react'

/**
 * Resalta un numero cuando cambia: en verde si sube y en rojo si baja, y vuelve poco a poco a su color.
 * `value` es el numero que se compara (redondeado a `precision` decimales, para no resaltar cambios que no se ven).
 */
export function Flash({ value, precision = 2, className = '', children }: { value: number | null | undefined; precision?: number; className?: string; children: ReactNode }) {
  const rounded = value == null ? null : Number(value.toFixed(precision))
  const [previous, setPrevious] = useState(rounded)
  const [flash, setFlash] = useState<{ up: boolean; n: number } | null>(null)
  // Se ajusta durante el render (patron recomendado por React para reaccionar a un cambio de prop)
  if (rounded !== previous) {
    setPrevious(rounded)
    if (rounded != null && previous != null) setFlash({ up: rounded > previous, n: (flash?.n ?? 0) + 1 })
  }
  return (
    // La clave cambia en cada subida o bajada: asi la animacion vuelve a empezar
    <span key={flash?.n ?? 0} className={`-mx-1 rounded-md px-1 ${flash ? (flash.up ? 'animate-flash-up' : 'animate-flash-down') : ''} ${className}`}>
      {children}
    </span>
  )
}
