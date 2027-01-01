import { createContext, useContext, useLayoutEffect } from 'react'

/**
 * Cuenta lo que le falta a una pagina para poder enseñarse entera (ver PageGate): datos que aun no han llegado por
 * primera vez y codigo que aun se esta descargando.
 */
export interface PageLoadTracker {
  /** Apunta algo pendiente; la funcion devuelta lo quita. */
  add: () => () => void
  /** Si no queda nada pendiente. */
  idle: () => boolean
  /** Avisa cada vez que deja de quedar algo pendiente. */
  onIdle: (listener: () => void) => () => void
}

export function createPageLoadTracker(): PageLoadTracker {
  let count = 0
  const listeners = new Set<() => void>()
  return {
    add() {
      count++
      let done = false
      return () => {
        if (done) return
        done = true
        count--
        // Al llegar a 0 se espera al final del ciclo: en el mismo cambio puede quitarse una cosa y empezar otra
        // (termina de llegar el codigo de la pagina y esta empieza a pedir sus datos)
        if (count === 0) queueMicrotask(() => count === 0 && listeners.forEach((l) => l()))
      }
    },
    idle: () => count === 0,
    onIdle(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** El contador de la pagina en la que se esta; fuera de una pagina (un panel de la barra lateral) no hay. */
export const PageLoadContext = createContext<PageLoadTracker | null>(null)

/** Mientras `pending`, la pagina en la que se esta no se enseña todavia (como mucho, un rato: ver PageGate). */
export function usePageLoading(pending: boolean) {
  const tracker = useContext(PageLoadContext)
  // En el layout effect, para que PageGate lo sepa antes de pintar: si todo estaba guardado, la pagina nueva sale
  // en el primer fotograma y no se llega a ver la anterior
  useLayoutEffect(() => {
    if (pending && tracker) return tracker.add()
  }, [pending, tracker])
}
