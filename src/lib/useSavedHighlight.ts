import { useCallback, useEffect, useRef, useState } from 'react'

/** Movimiento recien guardado que la lista resalta un momento. */
export function useSavedHighlight() {
  const [id, setId] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const mark = useCallback((savedId?: number) => {
    window.clearTimeout(timer.current)
    setId(null)
    if (savedId == null) return
    // Un fotograma sin resaltar: si se vuelve a guardar el mismo, la animacion empieza de nuevo
    requestAnimationFrame(() => setId(savedId))
    timer.current = window.setTimeout(() => setId(null), 4000)
  }, [])
  return [id, mark] as const
}
