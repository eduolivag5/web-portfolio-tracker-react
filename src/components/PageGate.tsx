import { Suspense, useContext, useEffect, useLayoutEffect, useState, type ContextType, type ReactNode } from 'react'
import { UNSAFE_LocationContext, useOutlet } from 'react-router'
import { createPageLoadTracker, PageLoadContext, usePageLoading } from '../lib/pageLoading'

/** Lo mas que se espera a que una pagina tenga sus datos antes de enseñarla igualmente (con lo que falte cargando). */
const MAX_WAIT_MS = 1500

type LocationValue = ContextType<typeof UNSAFE_LocationContext>

interface Entry {
  key: string
  element: ReactNode
  location: LocationValue
}

/**
 * Cambio de pagina de una vez: la pagina nueva se prepara sin verse mientras llegan su codigo y sus datos, y
 * entretanto se sigue viendo la anterior con una barra fina arriba. Cuando esta todo (o pasado MAX_WAIT_MS) aparece
 * entera con un fundido, en vez de ir rellenandose a trozos con huecos grises.
 * <p>
 * La pagina que se prepara es la misma que luego se ve (no se vuelve a montar): solo deja de estar oculta. Cambiar
 * solo la parte de la direccion tras «?» (otro mes, otro año) no es cambiar de pagina.
 */
export function PageGate() {
  const element = useOutlet()
  const location = useContext(UNSAFE_LocationContext)
  const key = location.location.pathname
  const [readyKey, setReadyKey] = useState<string | null>(null)
  const [last, setLast] = useState<Entry | null>(null)
  const ready = readyKey === key
  // La ultima pagina que se ha visto entera, tal cual estaba: es la que sigue en pantalla mientras se prepara otra
  if (ready && last?.location !== location) setLast({ key, element, location })
  const previous = !ready && last && last.key !== key ? last : null
  const shownKey = ready ? key : previous?.key

  useEffect(() => {
    if (ready) return
    const id = setTimeout(() => setReadyKey(key), MAX_WAIT_MS)
    return () => clearTimeout(id)
  }, [key, ready])

  // Al enseñar otra pagina se empieza arriba (no al pulsar el enlace: la anterior se queda donde estaba)
  useLayoutEffect(() => {
    if (shownKey) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [shownKey])

  return (
    <>
      {!ready && <div className="page-progress" role="progressbar" aria-label="Cargando la página" />}
      <div className="relative">
        {previous && <Slot key={previous.key} entry={previous} visible />}
        <Slot key={key} entry={{ key, element, location }} visible={ready} onReady={setReadyKey} />
      </div>
    </>
  )
}

/** Una pagina con su propia direccion y su contador de lo que le falta. Oculta, ocupa su sitio pero no se ve ni se toca. */
function Slot({ entry, visible, onReady }: { entry: Entry; visible: boolean; onReady?: (key: string) => void }) {
  const [tracker] = useState(createPageLoadTracker)
  const { key } = entry

  // Despues de los de la pagina: para entonces ya ha apuntado lo que le falta
  useLayoutEffect(() => {
    if (visible || !onReady) return
    if (tracker.idle()) {
      onReady(key)
      return
    }
    return tracker.onIdle(() => onReady(key))
  }, [visible, onReady, tracker, key])

  return (
    <div
      className={visible ? 'animate-page-in' : 'pointer-events-none invisible absolute inset-x-0 top-0'}
      inert={!visible}
      aria-hidden={visible ? undefined : true}
    >
      {/* useLocation y useSearchParams de la pagina ven su direccion, no la de la pagina a la que se va */}
      <UNSAFE_LocationContext.Provider value={entry.location}>
        <PageLoadContext.Provider value={tracker}>
          <Suspense fallback={<CodePending />}>{entry.element}</Suspense>
        </PageLoadContext.Provider>
      </UNSAFE_LocationContext.Provider>
    </div>
  )
}

/** Mientras se descarga el codigo de la pagina (solo la primera vez que se abre): cuenta como pendiente. */
function CodePending() {
  usePageLoading(true)
  return null
}
