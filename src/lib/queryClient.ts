import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Los datos se dan por buenos 5 minutos: navegar entre paginas no repite peticiones. No se quedan viejos porque
      // la actualizacion en vivo (cada 30 s) recarga todo en cuanto algo cambia en la API
      staleTime: 5 * 60_000,
      // Lo ya descargado se guarda un dia: volver a una pagina la pinta al instante, aunque haga rato
      gcTime: 24 * 60 * 60_000,
      // Un reintento basta: si la API esta caida, el error se muestra enseguida.
      // Los errores 4xx (sesion caducada, no encontrado...) no se arreglan repitiendo
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})
