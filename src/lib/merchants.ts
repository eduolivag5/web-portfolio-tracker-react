import { merchantLogos, type MerchantLogo } from './merchantLogos'

export type { MerchantLogo }

/** "COMPRA McDonald's Gran Vía" → " compra mcdonald s gran via " (con espacios en los extremos para buscar palabras). */
function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `
}

/**
 * Si la palabra aparece en el texto: como palabra completa, o al principio de una palabra si es larga ("netflixcom"
 * contiene netflix; "mangos" no es Mango).
 */
function contains(text: string, word: string): boolean {
  const w = normalize(word).trim()
  if (text.includes(` ${w} `)) return true
  return w.length >= 6 && !w.includes(' ') && text.includes(` ${w}`)
}

const cache = new Map<string, MerchantLogo | null>()

/**
 * Marca reconocida en una descripcion ("Netflix", "MCDONALDS GRAN VIA", "PAYPAL *SPOTIFY"...). Si coinciden varias,
 * gana la palabra mas larga: "YouTube Music" antes que "YouTube" y "Spotify" antes que "PayPal".
 */
export function merchantLogo(...texts: (string | null | undefined)[]): MerchantLogo | undefined {
  const key = texts.filter(Boolean).join(' | ')
  if (!key) return undefined
  if (!cache.has(key)) {
    const text = normalize(key)
    let best: { logo: MerchantLogo; length: number } | undefined
    for (const logo of merchantLogos) {
      for (const word of logo.words) {
        if ((!best || word.length > best.length) && contains(text, word)) best = { logo, length: word.length }
      }
    }
    cache.set(key, best?.logo ?? null)
  }
  return cache.get(key) ?? undefined
}

/** Blanco sobre fondos oscuros y casi negro sobre los claros (amarillos, blancos...). */
export function logoForeground(logo: MerchantLogo): string {
  if (logo.fg) return logo.fg
  const hex = logo.bg.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.6 ? '#141414' : '#ffffff'
}
