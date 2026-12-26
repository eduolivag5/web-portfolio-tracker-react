/** Exchanges y wallets que se pueden elegir en las operaciones de cripto (logos en public/logos). */
export interface Exchange {
  /** Nombre que se guarda en la operacion (campo platform). */
  name: string
  src: string
  /** Fondo del circulo donde va el logo. */
  background: string
  /** Tamaño del logo, en % del circulo. */
  size: number
}

export const exchanges: Exchange[] = [
  { name: 'BitUnix', src: '/logos/bitunix.png', background: '#000000', size: 100 },
  { name: 'Revolut', src: '/logos/revolut.svg', background: '#191c1f', size: 55 },
]

/** Exchange conocido a partir del nombre guardado (sin distinguir mayusculas). */
export function findExchange(name: string | null | undefined): Exchange | undefined {
  if (!name) return undefined
  const key = name.trim().toLowerCase()
  return exchanges.find((e) => e.name.toLowerCase() === key)
}
