import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Durante 30 s los datos se dan por buenos: navegar entre paginas no repite peticiones
      staleTime: 30_000,
      // Un reintento basta: si la API esta caida, el error se muestra enseguida.
      // Los errores 4xx (sesion caducada, no encontrado...) no se arreglan repitiendo
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})
