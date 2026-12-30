// Actualizacion en vivo: cada poco se pregunta a la API por la version de los datos (una peticion minima) y solo si
// ha cambiado (otro dispositivo, un recurrente que se ha apuntado solo, un precio nuevo...) se recargan los datos.
import type { QueryClient } from '@tanstack/react-query'
import { syncApi } from '../api/endpoints'

/** Cada cuanto se comprueba si hay cambios. */
export const LIVE_SYNC_INTERVAL_MS = 30_000

/** Ultima version conocida (null: aun no se sabe). */
let known: string | null = null

/** Pide la version a la API. Sin conexion no pasa nada: se vuelve a intentar en la siguiente vuelta. */
async function fetchVersion(): Promise<string | null> {
  try {
    return (await syncApi.version()).version
  } catch {
    return null
  }
}

/**
 * Comprueba si los datos han cambiado y, si es asi, marca toda la cache como desactualizada: lo que se ve en pantalla
 * se recarga sin vaciarse. La primera vez solo guarda la version.
 */
export async function checkForChanges(queryClient: QueryClient) {
  const version = await fetchVersion()
  if (version === null) return
  if (known !== null && version !== known) void queryClient.invalidateQueries()
  known = version
}

/**
 * Tras un cambio hecho desde esta pestaña (que ya recarga sus datos), se toma la version nueva como conocida:
 * asi la siguiente comprobacion no vuelve a recargarlo todo por un cambio propio.
 */
export function acceptOwnChanges() {
  void fetchVersion().then((version) => {
    if (version !== null) known = version
  })
}

/** Al cerrar sesion: la siguiente sesion empieza sin version conocida. */
export function resetLiveSync() {
  known = null
}
