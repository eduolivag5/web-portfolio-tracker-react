import { hexToHsl, hslToHex } from './color'
import { accountColor } from './theme'

/** Entidades con logo propio (en public/logos). */
export interface BankLogo {
  name: string
  src: string
  /** Fondo del circulo donde va el logo. */
  background: string
  /** Tamaño del logo, en % del circulo. */
  size: number
  /**
   * Color principal de la marca, para las cuentas en los graficos (aclarado si hace falta para verse sobre el fondo oscuro).
   * Sin el, logos en blanco y negro: la cuenta usa un color de la paleta.
   */
  color?: string
}

const banks: { pattern: RegExp; logo: BankLogo }[] = [
  { pattern: /santander/, logo: { name: 'Santander', src: '/logos/santander-white.png', background: '#ec0000', size: 56, color: '#f5242a' } },
  { pattern: /globalcaja/, logo: { name: 'Globalcaja', src: '/logos/globalcaja.png', background: '#0d5a46', size: 60, color: '#1fa37c' } },
  { pattern: /revolut/, logo: { name: 'Revolut', src: '/logos/revolut.svg', background: '#191c1f', size: 48 } },
  { pattern: /n26/, logo: { name: 'N26', src: '/logos/n26.svg', background: '#36a18b', size: 64, color: '#36a18b' } },
  { pattern: /traderepublic/, logo: { name: 'Trade Republic', src: '/logos/traderepublic.png', background: '#ffffff', size: 84 } },
]

/** Logo de la entidad si el nombre o la entidad de la cuenta la mencionan ("Trade Republic", "TradeRepublic", "N26"...). */
export function bankLogo(...texts: (string | null | undefined)[]): BankLogo | undefined {
  const normalized = texts
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
  return banks.find((b) => b.pattern.test(normalized))?.logo
}

/** Variaciones de luminosidad para distinguir varias cuentas del mismo banco: la primera lleva el color de la marca. */
const SHADES = [0, 0.16, -0.1, 0.28, -0.18]

/**
 * Color de cada cuenta en los graficos: el principal del logo de su banco o, si no hay, uno fijo de la paleta.
 * Varias cuentas del mismo banco llevan tonos distintos de su color (por orden de creacion, para que no cambien).
 */
export function accountBrandColors(accounts: { id: number; name: string; institution?: string | null }[]): Map<number, string> {
  const colors = new Map<number, string>()
  const usedPerBank = new Map<string, number>()
  for (const a of [...accounts].sort((x, y) => x.id - y.id)) {
    const logo = bankLogo(a.name, a.institution)
    if (!logo?.color) {
      colors.set(a.id, accountColor(a.id))
      continue
    }
    const index = usedPerBank.get(logo.name) ?? 0
    usedPerBank.set(logo.name, index + 1)
    const [h, s, l] = hexToHsl(logo.color)
    const shade = SHADES[index % SHADES.length]
    colors.set(a.id, hslToHex(h, s, Math.min(0.8, Math.max(0.3, l + shade))))
  }
  return colors
}
