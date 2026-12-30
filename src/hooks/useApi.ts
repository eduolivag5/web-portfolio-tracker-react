import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { acceptOwnChanges } from '../lib/liveSync'

/**
 * Carga datos de la API con cache (TanStack Query).
 * - `key` identifica los datos: dos componentes con la misma clave comparten la peticion y la cache.
 * - Al volver a una pagina se muestran al instante los datos guardados y se actualizan en segundo plano.
 * - Si cambia la clave (otro mes, otra busqueda...) se siguen viendo los datos anteriores hasta que llegan los nuevos.
 * Devuelve `reload` para refrescar tras crear, editar o borrar.
 */
export function useApi<T>(key: readonly unknown[], fetcher: () => Promise<T>) {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: key, queryFn: fetcher, placeholderData: keepPreviousData })

  // Un cambio puede afectar a varias pantallas (un movimiento cambia saldos, patrimonio...):
  // se marcan todos los datos como desactualizados; los visibles se recargan sin vaciarse.
  const reload = useCallback(() => {
    void queryClient.invalidateQueries()
    acceptOwnChanges()
  }, [queryClient])

  return {
    data: query.data,
    error: query.error ?? undefined,
    /** Sin datos todavia, o mostrando los de la clave anterior mientras llegan los nuevos. */
    loading: query.isPending || query.isPlaceholderData,
    reload,
  }
}
