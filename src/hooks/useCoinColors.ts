import { useQueries } from '@tanstack/react-query'
import { logoColor, storedLogoColor } from '../lib/coinColor'
import { accountColor } from '../lib/theme'

/**
 * Color de cada moneda, sacado del color principal de su logo (Bitcoin naranja, Ethereum azul...).
 * Mientras se analiza el logo, o si no tiene logo o es en blanco y negro, se usa un color fijo de la paleta.
 * Devuelve una funcion: color del activo con ese id.
 */
export function useCoinColors(coins: { id: number; cmcId?: string | null }[]): (id: number) => string {
  const withLogo = coins.filter((c): c is { id: number; cmcId: string } => !!c.cmcId)
  const colors = useQueries({
    queries: withLogo.map((c) => ({
      queryKey: ['coin-color', c.cmcId],
      queryFn: () => logoColor(c.cmcId),
      initialData: () => storedLogoColor(c.cmcId),
      staleTime: Infinity,
      gcTime: Infinity,
      retry: false,
    })),
  })
  const byId = new Map<number, string>()
  withLogo.forEach((c, i) => {
    const color = colors[i].data
    if (color) byId.set(c.id, color)
  })
  return (id) => byId.get(id) ?? accountColor(id)
}
