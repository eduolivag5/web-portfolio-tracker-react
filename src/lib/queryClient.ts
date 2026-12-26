import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Durante 30 s los datos se dan por buenos: navegar entre paginas no repite peticiones
      staleTime: 30_000,
      // Un reintento basta: si la API esta caida, el error se muestra enseguida
      retry: 1,
    },
  },
})
