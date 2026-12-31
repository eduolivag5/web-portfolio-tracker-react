// Cache de la API guardada en sessionStorage: al recargar la pagina se pinta al momento con lo ultimo que se vio y se
// actualiza en segundo plano. Va en sessionStorage, igual que la sesion: se borra al cerrar la pestaña y al cerrar
// sesion, asi que los datos no se quedan en el dispositivo mas alla de la sesion.
import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query'

const STORAGE_KEY = 'portfolio.cache.v1'
/** Lo guardado con mas de este tiempo no se usa. */
const MAX_AGE_MS = 12 * 60 * 60_000
/** Como mucho se escribe cada poco, no con cada respuesta. */
const WRITE_DELAY_MS = 1000

/** Consultas que no merece la pena guardar (busquedas al escribir). */
const SKIP = new Set(['crypto-search'])

function shouldKeep(key: readonly unknown[]): boolean {
  const id = key.slice(0, 2).join('-')
  return !SKIP.has(id)
}

/** Pone en la cache lo guardado en esta pestaña (si es reciente). */
export function restoreQueryCache(queryClient: QueryClient) {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as { savedAt: number; state: unknown }
    if (Date.now() - saved.savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(STORAGE_KEY)
      return
    }
    hydrate(queryClient, saved.state as Parameters<typeof hydrate>[1])
    // Se pinta con esto, pero se da por viejo: cada pagina lo actualiza en segundo plano al abrirse
    void queryClient.invalidateQueries({ refetchType: 'none' })
  } catch {
    sessionStorage.removeItem(STORAGE_KEY)
  }
}

/** Guarda la cache cada vez que cambia (agrupando los cambios). Devuelve la funcion para dejar de guardar. */
export function persistQueryCache(queryClient: QueryClient): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    timer = undefined
    try {
      const state = dehydrate(queryClient, {
        shouldDehydrateQuery: (q) => q.state.status === 'success' && shouldKeep(q.queryKey),
      })
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), state }))
    } catch {
      // Sin sitio en el almacenamiento: no se guarda, la web funciona igual
      sessionStorage.removeItem(STORAGE_KEY)
    }
  }
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' || event.type === 'removed') timer ??= setTimeout(save, WRITE_DELAY_MS)
  })
  return () => {
    clearTimeout(timer)
    unsubscribe()
  }
}

/** Al cerrar sesion: se borra lo guardado. */
export function clearPersistedQueryCache() {
  sessionStorage.removeItem(STORAGE_KEY)
}
